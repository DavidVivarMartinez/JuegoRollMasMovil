package es.eclipse.backend.web;

import es.eclipse.backend.security.EclipsePrincipal;
import es.eclipse.backend.seed.GameResetService;
import es.eclipse.backend.service.AuditService;
import es.eclipse.backend.service.RealtimePublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Reinicio de la partida desde el panel del máster, sin tocar el servidor (lo mismo que APP_SEED_RELOAD_CONTENT). */
@RestController
@RequestMapping("/api/master/session")
@PreAuthorize("hasRole('MASTER')")
public class GameResetController {

    private final GameResetService resetService;
    private final RealtimePublisher publisher;
    private final AuditService audit;

    public GameResetController(GameResetService resetService, RealtimePublisher publisher, AuditService audit) {
        this.resetService = resetService;
        this.publisher = publisher;
        this.audit = audit;
    }

    @PostMapping("/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void reset(@AuthenticationPrincipal EclipsePrincipal me) {
        resetService.reset(me.sessionId());
        audit.log(me.sessionId(), me.playerId(), me.name(), "SESSION_RESET", null, "Partida reiniciada desde el panel");
        // todas las pantallas recargan para empezar limpias
        publisher.toSession(me.sessionId(), "RESET", null);
        publisher.toMaster(me.sessionId(), "RESET", null);
        publisher.toDisplay(me.sessionId(), "RESET", null);
    }
}
