package es.eclipse.backend.service;

import es.eclipse.backend.domain.GameSession;
import es.eclipse.backend.domain.Player;
import es.eclipse.backend.domain.Role;
import es.eclipse.backend.repository.GameSessionRepository;
import es.eclipse.backend.repository.PlayerRepository;
import es.eclipse.backend.security.EclipsePrincipal;
import es.eclipse.backend.security.TokenService;
import es.eclipse.backend.web.error.ActionRejectedException;
import es.eclipse.backend.web.error.InvalidCodeException;
import es.eclipse.backend.web.error.NotFoundException;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Entrada con código y resolución de tokens. Entrar de nuevo con el mismo código rota el token (revoca el anterior). */
@Service
public class AuthService {

    private final PlayerRepository players;
    private final GameSessionRepository sessions;
    private final TokenService tokens;
    private final AuditService audit;

    public AuthService(PlayerRepository players, GameSessionRepository sessions, TokenService tokens, AuditService audit) {
        this.players = players;
        this.sessions = sessions;
        this.tokens = tokens;
        this.audit = audit;
    }

    @Transactional
    public JoinResult join(String rawCode) {
        String code = tokens.normalizeCode(rawCode);
        if (code.isEmpty()) {
            throw new InvalidCodeException();
        }
        Player player = players.findByAccessCodeHash(tokens.sha256Hex(code)).orElseThrow(InvalidCodeException::new);
        GameSession session = sessions.findById(player.getSessionId())
                .orElseThrow(() -> new NotFoundException("Sesión no encontrada"));

        String token = tokens.newToken();
        player.issueToken(tokens.sha256Hex(token), Instant.now());
        audit.log(session.getId(), player.getId(), player.getName(), "JOIN", player.getRole().name(), null);
        return new JoinResult(token, player, session);
    }

    @Transactional(readOnly = true)
    public Optional<EclipsePrincipal> authenticate(String rawToken) {
        if (rawToken == null || rawToken.isBlank()) {
            return Optional.empty();
        }
        return players.findByTokenHash(tokens.sha256Hex(rawToken.trim())).map(AuthService::principalOf);
    }

    /** Cierra la sesión del propio participante. */
    @Transactional
    public void revoke(UUID playerId) {
        players.findById(playerId).ifPresent(Player::revokeToken);
    }

    /** El máster expulsa a un jugador de su partida: tendrá que volver a introducir el código. */
    @Transactional
    public void revokeBy(EclipsePrincipal master, UUID playerId) {
        Player player = players.findById(playerId)
                .filter(p -> p.getSessionId().equals(master.sessionId()))
                .orElseThrow(() -> new NotFoundException("Jugador no encontrado"));
        player.revokeToken();
        audit.log(master.sessionId(), master.playerId(), master.name(), "REVOKE_TOKEN", player.getName(), null);
    }

    /**
     * El máster cambia el código de acceso de cualquier participante de su partida (incluido el suyo).
     * Si no se indica código, se genera uno aleatorio. Devuelve el código en claro una única vez.
     */
    @Transactional
    public CodeChange changeCode(EclipsePrincipal master, UUID playerId, String requestedCode) {
        Player player = players.findByIdAndSessionId(playerId, master.sessionId())
                .orElseThrow(() -> new NotFoundException("Participante no encontrado"));

        String display;
        if (requestedCode == null || requestedCode.isBlank()) {
            display = generateUnique(player);
        } else {
            display = requestedCode.trim().toUpperCase(java.util.Locale.ROOT);
            String normalized = tokens.normalizeCode(display);
            if (normalized.length() < 4 || normalized.length() > 30) {
                throw new ActionRejectedException("El código debe tener entre 4 y 30 letras o números");
            }
            players.findByAccessCodeHash(tokens.sha256Hex(normalized))
                    .filter(other -> !other.getId().equals(player.getId()))
                    .ifPresent(other -> {
                        throw new ActionRejectedException("Ese código ya lo usa otro participante");
                    });
        }
        player.changeAccessCode(tokens.sha256Hex(tokens.normalizeCode(display)));
        // nunca se guarda el código en claro, tampoco en la auditoría
        audit.log(master.sessionId(), master.playerId(), master.name(), "ACCESS_CODE_CHANGE", player.getName(), null);
        return new CodeChange(player.getId(), player.getName(), display);
    }

    /** Cambia el nombre del jugador (no el del personaje). Solo para jugadores: máster y TV no se renombran. */
    @Transactional
    public Player renamePlayer(EclipsePrincipal master, UUID playerId, String requestedName) {
        Player player = players.findByIdAndSessionId(playerId, master.sessionId())
                .orElseThrow(() -> new NotFoundException("Participante no encontrado"));
        if (player.getRole() != Role.PLAYER) {
            throw new ActionRejectedException("Solo se puede cambiar el nombre de los jugadores");
        }
        String name = requestedName == null ? "" : requestedName.trim().replaceAll("\\s+", " ");
        if (name.isEmpty() || name.length() > 40) {
            throw new ActionRejectedException("El nombre debe tener entre 1 y 40 caracteres");
        }
        String before = player.getName();
        player.renamePlayer(name);
        audit.log(master.sessionId(), master.playerId(), master.name(), "PLAYER_RENAME", before, name);
        return player;
    }

    private String generateUnique(Player player) {
        String prefix = codePrefix(player);
        for (int attempt = 0; attempt < 20; attempt++) {
            String candidate = tokens.newAccessCode(prefix, player.getRole() == es.eclipse.backend.domain.Role.PLAYER ? 1 : 2);
            if (players.findByAccessCodeHash(tokens.sha256Hex(tokens.normalizeCode(candidate))).isEmpty()) {
                return candidate;
            }
        }
        throw new IllegalStateException("No se pudo generar un código único");
    }

    static String codePrefix(Player player) {
        if (player.getRole() == es.eclipse.backend.domain.Role.MASTER) {
            return "MST";
        }
        if (player.getRole() == es.eclipse.backend.domain.Role.DISPLAY) {
            return "TV";
        }
        String character = player.getCharacterCode() == null ? "" : player.getCharacterCode();
        return switch (character) {
            case "ENGINEER" -> "ING";
            case "MEDIC" -> "MED";
            case "SECURITY" -> "SEG";
            case "SCIENTIST" -> "CIE";
            default -> "TRP";
        };
    }

    public record CodeChange(UUID playerId, String name, String code) {}

    /**
     * El máster abre la pantalla de mesa en otra ventana de su propio ordenador sin teclear el código:
     * se emite un token nuevo para el participante "pantalla" (la TV que estuviera conectada en otro sitio sale).
     */
    @Transactional
    public JoinResult displayLink(EclipsePrincipal master) {
        Player display = players.findBySessionIdAndRoleOrderByCreatedAtAsc(master.sessionId(), es.eclipse.backend.domain.Role.DISPLAY)
                .stream().findFirst()
                .orElseThrow(() -> new NotFoundException("La partida no tiene pantalla de mesa"));
        GameSession session = sessions.findById(master.sessionId())
                .orElseThrow(() -> new NotFoundException("Sesión no encontrada"));
        String token = tokens.newToken();
        display.issueToken(tokens.sha256Hex(token), Instant.now());
        audit.log(master.sessionId(), master.playerId(), master.name(), "DISPLAY_LINK", display.getName(), null);
        return new JoinResult(token, display, session);
    }

    public static EclipsePrincipal principalOf(Player p) {
        return new EclipsePrincipal(p.getId(), p.getSessionId(), p.getRole(), p.getName(), p.getCharacterName());
    }

    public record JoinResult(String token, Player player, GameSession session) {}
}
