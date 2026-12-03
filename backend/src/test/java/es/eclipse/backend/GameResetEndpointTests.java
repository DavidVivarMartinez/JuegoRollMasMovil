package es.eclipse.backend;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

/** El máster reinicia la partida desde el panel: se borra lo jugado y solo el máster puede hacerlo. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties =
        "spring.datasource.url=jdbc:h2:mem:reinicio;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DEFAULT_NULL_ORDERING=HIGH;DB_CLOSE_DELAY=-1")
@ActiveProfiles("test")
class GameResetEndpointTests {

    private static final HttpClient HTTP = HttpClient.newHttpClient();

    @Value("${local.server.port}")
    int port;

    record Resp(int status, String body) {}

    @Test
    void elMasterReiniciaYElJugadorNoPuede() throws Exception {
        String master = token("ECLIPSE-MASTER");
        String david = token("ING-7731");

        // algo jugado: un mensaje para todos, un sector cambiado y gestación
        assertEquals(201, call("POST", "/api/master/messages", master,
                "{\"recipientId\":null,\"senderLabel\":\"MATRIZ\",\"text\":\"Prueba de reinicio\",\"type\":\"SYSTEM\"}").status());
        assertEquals(200, call("PATCH", "/api/master/map/PUENTE", master, "{\"status\":\"DANGER\",\"note\":\"x\"}").status());
        assertTrue(call("GET", "/api/player/messages", david, null).body().contains("Prueba de reinicio"));

        assertEquals(403, call("POST", "/api/master/session/reset", david, null).status(), "un jugador no reinicia");
        Resp reset = call("POST", "/api/master/session/reset", master, null);
        assertEquals(204, reset.status(), reset.body());

        // los tokens siguen valiendo: nadie tiene que volver a meter el código
        Resp msgs = call("GET", "/api/player/messages", david, null);
        assertEquals(200, msgs.status(), msgs.body());
        assertFalse(msgs.body().contains("Prueba de reinicio"), msgs.body());
        String me = call("GET", "/api/player/me", david, null).body();
        assertTrue(me.contains("\"code\":\"PUENTE\",\"name\":\"Puente\",\"status\":\"OPEN\""), me);
        assertTrue(me.contains("\"code\":\"CONDUCTO4\",\"name\":null"), me);
    }

    private String token(String code) throws Exception {
        Resp r = call("POST", "/api/session/join", null, "{\"code\":\"" + code + "\"}");
        assertEquals(200, r.status(), r.body());
        Matcher m = Pattern.compile("\"token\"\\s*:\\s*\"([^\"]*)\"").matcher(r.body());
        assertTrue(m.find(), r.body());
        return m.group(1);
    }

    private Resp call(String method, String path, String token, String json) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .header("Content-Type", "application/json");
        if (token != null) {
            b.header("Authorization", "Bearer " + token);
        }
        b.method(method, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json));
        HttpResponse<String> r = HTTP.send(b.build(), HttpResponse.BodyHandlers.ofString());
        return new Resp(r.statusCode(), r.body());
    }
}
