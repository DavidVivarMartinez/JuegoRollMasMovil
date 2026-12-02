package es.eclipse.backend.web;

import es.eclipse.backend.domain.MapImage;
import es.eclipse.backend.security.EclipsePrincipal;
import es.eclipse.backend.service.AuthService;
import es.eclipse.backend.service.DisplayService;
import es.eclipse.backend.web.dto.DisplayDtos.DisplayBootstrap;
import es.eclipse.backend.web.dto.DisplayDtos.DisplayState;
import es.eclipse.backend.web.dto.Dtos.JoinResponse;
import es.eclipse.backend.web.dto.MapImageDto;
import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Pantalla de mesa (TV). Lectura: TV y máster. Escritura: solo máster. */
@RestController
public class DisplayController {

    private final DisplayService display;
    private final AuthService auth;

    public DisplayController(DisplayService display, AuthService auth) {
        this.display = display;
        this.auth = auth;
    }

    // ---- lectura (TV y máster)

    @GetMapping("/api/display/bootstrap")
    @PreAuthorize("hasAnyRole('MASTER','DISPLAY')")
    public DisplayBootstrap bootstrap(@AuthenticationPrincipal EclipsePrincipal me) {
        return display.bootstrap(me);
    }

    /** Las imágenes no cambian nunca (un mapa nuevo tiene otro id), así que se pueden cachear. */
    @GetMapping("/api/display/maps/{id}/image")
    @PreAuthorize("hasAnyRole('MASTER','DISPLAY')")
    public ResponseEntity<byte[]> image(@AuthenticationPrincipal EclipsePrincipal me, @PathVariable long id) {
        MapImage map = display.image(me.sessionId(), id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(map.getContentType()))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePrivate())
                .body(map.getData());
    }

    /** Escenario para la TV (la variante de luz por parámetro). Van dentro del jar y no cambian: se cachean. */
    @GetMapping("/api/display/zones/{id}/image")
    @PreAuthorize("hasAnyRole('MASTER','DISPLAY')")
    public ResponseEntity<byte[]> zoneImage(@PathVariable String id, @RequestParam(required = false) String variant) {
        return webp(display.zoneTvImage(id, variant));
    }

    /** Vista de máster del escenario: nombres, pistas y objetos marcados. Nunca llega a la TV. */
    @GetMapping("/api/master/zones/{id}/image")
    @PreAuthorize("hasRole('MASTER')")
    public ResponseEntity<byte[]> zoneMasterImage(@PathVariable String id) {
        return webp(display.zoneMasterImage(id));
    }

    private static ResponseEntity<byte[]> webp(byte[] data) {
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("image/webp"))
                .cacheControl(CacheControl.maxAge(Duration.ofDays(1)).cachePrivate())
                .body(data);
    }

    // ---- escritura (máster)

    /** Reloj de la sesión: {"action": "START" | "PAUSE" | "RESET"}. La hora la pone el servidor. */
    @PostMapping("/api/master/display/clock")
    @PreAuthorize("hasRole('MASTER')")
    public DisplayState clock(@AuthenticationPrincipal EclipsePrincipal me, @RequestBody ClockRequest request) {
        return display.clock(me, request == null ? null : request.action());
    }

    public record ClockRequest(String action) {}

    @PutMapping("/api/master/display")
    @PreAuthorize("hasRole('MASTER')")
    public DisplayState save(@AuthenticationPrincipal EclipsePrincipal me, @RequestBody DisplayState state) {
        return display.save(me, state);
    }

    /** Cuerpo = bytes de la imagen (ya redimensionada en el móvil). Ancho y alto los calcula el cliente. */
    @PostMapping(value = "/api/master/maps",
            consumes = {MediaType.IMAGE_JPEG_VALUE, MediaType.IMAGE_PNG_VALUE, "image/webp", "video/mp4", "video/webm"})
    @PreAuthorize("hasRole('MASTER')")
    @ResponseStatus(HttpStatus.CREATED)
    public MapImageDto upload(@AuthenticationPrincipal EclipsePrincipal me,
                              @RequestParam(required = false) String name,
                              @RequestParam int width,
                              @RequestParam int height,
                              @RequestHeader("Content-Type") String contentType,
                              @RequestBody byte[] data) {
        return display.upload(me, name, contentType, width, height, data);
    }

    /** Acceso de la pantalla para abrirla en otra ventana o monitor del ordenador del máster. */
    @PostMapping("/api/master/display/link")
    @PreAuthorize("hasRole('MASTER')")
    public JoinResponse displayLink(@AuthenticationPrincipal EclipsePrincipal me) {
        AuthService.JoinResult r = auth.displayLink(me);
        return new JoinResponse(r.token(), r.player().getRole(), r.player().getId(), r.player().getSessionId(),
                r.player().getName(), r.player().getCharacterName(), r.player().getCharacterCode());
    }

    @DeleteMapping("/api/master/maps/{id}")
    @PreAuthorize("hasRole('MASTER')")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMap(@AuthenticationPrincipal EclipsePrincipal me, @PathVariable long id) {
        display.deleteMap(me, id);
    }
}
