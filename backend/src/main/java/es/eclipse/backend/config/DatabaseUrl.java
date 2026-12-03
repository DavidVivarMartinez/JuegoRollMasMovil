package es.eclipse.backend.config;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Function;

/**
 * Netlify DB (Neon) entrega la conexión como una sola URL: {@code postgresql://usuario:clave@host/base?sslmode=require}.
 * Spring necesita la URL en formato JDBC y el usuario y la clave aparte, así que se traduce antes de arrancar.
 * Si ya está definida SPRING_DATASOURCE_URL, manda esa y aquí no se toca nada.
 */
public final class DatabaseUrl {

    /** Por orden de preferencia: la conexión directa va mejor con Flyway y el pool de Hikari que la de PgBouncer. */
    static final String[] VARIABLES = {"NETLIFY_DATABASE_URL_UNPOOLED", "NETLIFY_DATABASE_URL", "DATABASE_URL"};

    private DatabaseUrl() {
    }

    /** Lee las variables de entorno y deja la conexión en propiedades del sistema (spring.datasource.*). */
    public static void apply() {
        if (System.getenv("SPRING_DATASOURCE_URL") != null || System.getProperty("spring.datasource.url") != null) {
            return;
        }
        resolve(System::getenv).forEach(System::setProperty);
    }

    static Map<String, String> resolve(Function<String, String> env) {
        for (String name : VARIABLES) {
            String value = env.apply(name);
            if (value != null && !value.isBlank()) {
                return toSpringProperties(value.trim());
            }
        }
        return Map.of();
    }

    static Map<String, String> toSpringProperties(String url) {
        Map<String, String> props = new LinkedHashMap<>();
        if (url.startsWith("jdbc:")) {
            props.put("spring.datasource.url", url);
            return props;
        }
        URI uri = URI.create(url);
        String scheme = uri.getScheme();
        if (uri.getHost() == null || !("postgres".equals(scheme) || "postgresql".equals(scheme))) {
            throw new IllegalArgumentException("La URL de la base de datos debe ser postgresql://usuario:clave@host/base");
        }
        StringBuilder jdbc = new StringBuilder("jdbc:postgresql://").append(uri.getHost());
        if (uri.getPort() != -1) {
            jdbc.append(':').append(uri.getPort());
        }
        jdbc.append(uri.getRawPath() == null || uri.getRawPath().isEmpty() ? "/" : uri.getRawPath());
        String query = uri.getRawQuery();
        if (query == null || query.isEmpty()) {
            jdbc.append("?sslmode=require");
        } else {
            jdbc.append('?').append(query);
            if (!query.contains("sslmode=")) {
                jdbc.append("&sslmode=require");
            }
        }
        props.put("spring.datasource.url", jdbc.toString());
        String userInfo = uri.getRawUserInfo();
        if (userInfo != null) {
            int colon = userInfo.indexOf(':');
            String user = colon == -1 ? userInfo : userInfo.substring(0, colon);
            props.put("spring.datasource.username", URLDecoder.decode(user, StandardCharsets.UTF_8));
            if (colon != -1) {
                props.put("spring.datasource.password", URLDecoder.decode(userInfo.substring(colon + 1), StandardCharsets.UTF_8));
            }
        }
        return props;
    }
}
