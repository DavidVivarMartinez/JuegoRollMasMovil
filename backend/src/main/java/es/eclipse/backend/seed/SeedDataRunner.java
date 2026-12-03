package es.eclipse.backend.seed;

import es.eclipse.backend.config.AppProperties;
import es.eclipse.backend.domain.GameModule;
import es.eclipse.backend.domain.GameSession;
import es.eclipse.backend.domain.ModuleState;
import es.eclipse.backend.domain.Player;
import es.eclipse.backend.domain.PlayerState;
import es.eclipse.backend.domain.Role;
import es.eclipse.backend.repository.DisplayStateRepository;
import es.eclipse.backend.repository.GameSessionRepository;
import es.eclipse.backend.repository.MessageRepository;
import es.eclipse.backend.repository.ModuleStateRepository;
import es.eclipse.backend.repository.PlayerActionRepository;
import es.eclipse.backend.repository.PlayerRepository;
import es.eclipse.backend.repository.PlayerStateRepository;
import es.eclipse.backend.security.TokenService;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Crea la partida configurada en {@code app.seed} si la base de datos está vacía y, en cualquier caso,
 * carga el contenido de game-content.yml en la partida si todavía no lo tiene.
 */
@Component
public class SeedDataRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(SeedDataRunner.class);

    private final AppProperties props;
    private final GameSessionRepository sessions;
    private final PlayerRepository players;
    private final PlayerStateRepository states;
    private final ModuleStateRepository modules;
    private final TokenService tokens;
    private final ContentSeeder contentSeeder;
    private final MessageRepository messages;
    private final PlayerActionRepository actions;
    private final DisplayStateRepository displays;

    public SeedDataRunner(AppProperties props, GameSessionRepository sessions, PlayerRepository players,
                          PlayerStateRepository states, ModuleStateRepository modules, TokenService tokens,
                          ContentSeeder contentSeeder, MessageRepository messages, PlayerActionRepository actions,
                          DisplayStateRepository displays) {
        this.props = props;
        this.sessions = sessions;
        this.players = players;
        this.states = states;
        this.modules = modules;
        this.tokens = tokens;
        this.contentSeeder = contentSeeder;
        this.messages = messages;
        this.actions = actions;
        this.displays = displays;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        AppProperties.Seed seed = props.seed();
        if (!seed.enabled()) {
            return;
        }
        GameSession existing = sessions.findAll().stream().findFirst().orElse(null);
        if (existing != null) {
            log.info("Seed omitido: ya existe la partida '{}'", existing.getName());
            if (seed.reloadContent()) {
                reload(existing.getId(), seed);
            }
            contentSeeder.seedIfEmpty(existing.getId());
            ensureDisplay(existing.getId(), seed);
            return;
        }
        if (seed.masterCode() == null || seed.masterCode().isBlank() || seed.players().isEmpty()) {
            log.warn("Seed activado pero sin master-code o sin jugadores: no se crea nada");
            return;
        }

        GameSession session = sessions.save(new GameSession(UUID.randomUUID(), seed.sessionName()));
        players.save(Player.master(session.getId(), seed.masterName(), hash(seed.masterCode())));

        StringBuilder codes = new StringBuilder();
        codes.append("\n==========================================================\n");
        codes.append("  PROTOCOLO: ECLIPSE — códigos de acceso (solo desarrollo)\n");
        codes.append("----------------------------------------------------------\n");
        codes.append(String.format("  %-28s %s%n", "MÁSTER", seed.masterCode()));
        for (AppProperties.SeedPlayer sp : seed.players()) {
            Player player = players.save(Player.player(session.getId(), sp.name(), sp.character(), sp.characterCode(), hash(sp.code())));
            states.save(new PlayerState(player.getId(), sp.health(), sp.infection()));
            for (GameModule module : GameModule.values()) {
                modules.save(new ModuleState(session.getId(), player.getId(), module));
            }
            codes.append(String.format("  %-28s %s%n", sp.name() + " (" + sp.character() + ")", sp.code()));
        }
        codes.append("==========================================================");

        if (seed.displayCode() != null && !seed.displayCode().isBlank()) {
            // antes de la línea final de "====="
            codes.insert(codes.lastIndexOf("\n") + 1, String.format("  %-28s %s%n", "PANTALLA (TV)", seed.displayCode()));
        }
        log.info("Partida '{}' creada con {} jugadores", session.getName(), seed.players().size());
        contentSeeder.seedIfEmpty(session.getId());
        ensureDisplay(session.getId(), seed);
        if (seed.printCodes()) {
            log.warn("{}", codes);
        }
    }

    /** Recarga el contenido y pone a cada personaje el nombre y la infección de la configuración (por character-code). */
    private void reload(UUID sessionId, AppProperties.Seed seed) {
        for (Player p : players.findBySessionIdAndRoleOrderByCreatedAtAsc(sessionId, Role.PLAYER)) {
            seed.players().stream()
                    .filter(sp -> sp.characterCode() != null && sp.characterCode().equals(p.getCharacterCode()))
                    .findFirst()
                    .ifPresent(sp -> {
                        p.renameCharacter(sp.character());
                        states.findById(p.getId()).ifPresent(st -> st.update(sp.health(), sp.infection(), null, false));
                    });
        }
        // lo jugado (mensajes, registro de acciones, pantalla de la TV y módulos bloqueados) también se borra:
        // tras una partida de prueba, la de verdad empieza limpia
        messages.deleteBySessionId(sessionId);
        actions.deleteBySessionId(sessionId);
        displays.findById(sessionId).ifPresent(displays::delete);
        modules.findBySessionId(sessionId).forEach(m -> m.update(false, true));
        contentSeeder.reload(sessionId);
        log.warn("Partida reiniciada y contenido recargado desde game-content.yml. Quita APP_SEED_RELOAD_CONTENT antes del próximo arranque.");
    }

    /** Crea el participante "pantalla de mesa" si la partida no tiene ninguno (también en partidas ya existentes). */
    private void ensureDisplay(UUID sessionId, AppProperties.Seed seed) {
        if (seed.displayCode() == null || seed.displayCode().isBlank()) {
            return;
        }
        if (!players.findBySessionIdAndRoleOrderByCreatedAtAsc(sessionId, Role.DISPLAY).isEmpty()) {
            return;
        }
        String codeHash = hash(seed.displayCode());
        if (players.findByAccessCodeHash(codeHash).isPresent()) {
            log.warn("No se crea la pantalla de mesa: su código ya lo usa otro participante");
            return;
        }
        players.save(Player.display(sessionId, seed.displayName(), codeHash));
        log.info("Pantalla de mesa creada");
    }

    private String hash(String code) {
        return tokens.sha256Hex(tokens.normalizeCode(code));
    }
}
