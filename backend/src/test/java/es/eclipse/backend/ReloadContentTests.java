package es.eclipse.backend;

import static org.assertj.core.api.Assertions.assertThat;

import es.eclipse.backend.domain.DisplayStateRecord;
import es.eclipse.backend.domain.Message;
import es.eclipse.backend.domain.MessageType;
import es.eclipse.backend.domain.ModuleState;
import es.eclipse.backend.domain.Player;
import es.eclipse.backend.domain.PlayerState;
import es.eclipse.backend.domain.Role;
import es.eclipse.backend.repository.DisplayStateRepository;
import es.eclipse.backend.repository.GameSessionRepository;
import es.eclipse.backend.repository.MessageRepository;
import es.eclipse.backend.repository.ModuleStateRepository;
import es.eclipse.backend.repository.PlayerRepository;
import es.eclipse.backend.repository.PlayerStateRepository;
import es.eclipse.backend.seed.SeedDataRunner;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

/** Con APP_SEED_RELOAD_CONTENT, un arranque deja la partida como nueva aunque ya se haya jugado una de prueba. */
@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:recarga;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1",
        "app.seed.reload-content=true"
})
@ActiveProfiles("test")
class ReloadContentTests {

    @Autowired SeedDataRunner runner;
    @Autowired GameSessionRepository sessions;
    @Autowired PlayerRepository players;
    @Autowired PlayerStateRepository states;
    @Autowired ModuleStateRepository modules;
    @Autowired MessageRepository messages;
    @Autowired DisplayStateRepository displays;

    @Test
    void recargarBorraLoJugado() {
        UUID sessionId = sessions.findAll().get(0).getId();
        Player first = players.findBySessionIdAndRoleOrderByCreatedAtAsc(sessionId, Role.PLAYER).get(0);

        // una partida de prueba: mensajes, TV, gestación, biometría falsa y un módulo bloqueado
        messages.save(new Message(sessionId, null, "MATRIZ", "Prueba para todos", MessageType.SYSTEM));
        messages.save(new Message(sessionId, first.getId(), "···", "Prueba privada", MessageType.TEXT));
        displays.save(new DisplayStateRecord(sessionId, "{}"));
        PlayerState state = states.findById(first.getId()).orElseThrow();
        state.update(40, 61, null, true);
        states.save(state);
        ModuleState module = modules.findBySessionId(sessionId).get(0);
        module.update(true, false);
        modules.save(module);

        runner.run(new DefaultApplicationArguments());

        assertThat(messages.findBySessionIdOrderByCreatedAtAscIdAsc(sessionId)).isEmpty();
        assertThat(displays.findById(sessionId)).isEmpty();
        PlayerState after = states.findById(first.getId()).orElseThrow();
        assertThat(after.getInfection()).isZero();
        assertThat(after.isFakeBiometrics()).isFalse();
        assertThat(modules.findBySessionId(sessionId)).allMatch(ModuleState::isUsable);
        assertThat(players.findBySessionIdAndRoleOrderByCreatedAtAsc(sessionId, Role.PLAYER))
                .extracting(Player::getId).contains(first.getId());
    }
}
