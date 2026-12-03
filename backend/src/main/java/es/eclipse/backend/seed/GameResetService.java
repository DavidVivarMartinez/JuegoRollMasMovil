package es.eclipse.backend.seed;

import es.eclipse.backend.config.AppProperties;
import es.eclipse.backend.domain.Player;
import es.eclipse.backend.domain.Role;
import es.eclipse.backend.domain.SessionStatus;
import es.eclipse.backend.repository.DisplayStateRepository;
import es.eclipse.backend.repository.GameSessionRepository;
import es.eclipse.backend.repository.MessageRepository;
import es.eclipse.backend.repository.ModuleStateRepository;
import es.eclipse.backend.repository.PlayerActionRepository;
import es.eclipse.backend.repository.PlayerRepository;
import es.eclipse.backend.repository.PlayerStateRepository;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Deja la partida como nueva: personajes y estados de app.seed, contenido de game-content.yml y nada de lo jugado
 * (mensajes, registro de acciones, pantalla de la TV, módulos bloqueados, cuenta atrás). Conserva los participantes,
 * sus códigos de acceso y los mapas subidos.
 */
@Service
public class GameResetService {

    private static final Logger log = LoggerFactory.getLogger(GameResetService.class);

    private final AppProperties props;
    private final GameSessionRepository sessions;
    private final PlayerRepository players;
    private final PlayerStateRepository states;
    private final ModuleStateRepository modules;
    private final MessageRepository messages;
    private final PlayerActionRepository actions;
    private final DisplayStateRepository displays;
    private final ContentSeeder contentSeeder;

    public GameResetService(AppProperties props, GameSessionRepository sessions, PlayerRepository players,
                            PlayerStateRepository states, ModuleStateRepository modules, MessageRepository messages,
                            PlayerActionRepository actions, DisplayStateRepository displays, ContentSeeder contentSeeder) {
        this.props = props;
        this.sessions = sessions;
        this.players = players;
        this.states = states;
        this.modules = modules;
        this.messages = messages;
        this.actions = actions;
        this.displays = displays;
        this.contentSeeder = contentSeeder;
    }

    @Transactional
    public void reset(UUID sessionId) {
        AppProperties.Seed seed = props.seed();
        for (Player p : players.findBySessionIdAndRoleOrderByCreatedAtAsc(sessionId, Role.PLAYER)) {
            seed.players().stream()
                    .filter(sp -> sp.characterCode() != null && sp.characterCode().equals(p.getCharacterCode()))
                    .findFirst()
                    .ifPresent(sp -> {
                        p.renameCharacter(sp.character());
                        states.findById(p.getId()).ifPresent(st -> st.update(sp.health(), sp.infection(), null, false));
                    });
        }
        messages.deleteBySessionId(sessionId);
        actions.deleteBySessionId(sessionId);
        displays.findById(sessionId).ifPresent(r -> displays.delete(r));
        modules.findBySessionId(sessionId).forEach(m -> m.update(false, true));
        sessions.findById(sessionId).ifPresent(s -> {
            s.clearCountdown();
            s.setStatus(SessionStatus.LOBBY);
        });
        contentSeeder.reload(sessionId);
        log.warn("Partida {} reiniciada: contenido recargado desde game-content.yml y borrado lo jugado", sessionId);
    }
}
