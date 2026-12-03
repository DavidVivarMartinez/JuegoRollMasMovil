package es.eclipse.backend.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import java.util.Map;
import org.junit.jupiter.api.Test;

class DatabaseUrlTests {

    @Test
    void traduceLaUrlDeNetlifyDb() {
        Map<String, String> props = DatabaseUrl.toSpringProperties(
                "postgresql://neondb_owner:npg_a%40b@ep-x-123.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require");

        assertThat(props)
                .containsEntry("spring.datasource.url",
                        "jdbc:postgresql://ep-x-123.eu-central-1.aws.neon.tech/neondb?sslmode=require&channel_binding=require")
                .containsEntry("spring.datasource.username", "neondb_owner")
                .containsEntry("spring.datasource.password", "npg_a@b");
    }

    @Test
    void anadeSslYRespetaElPuerto() {
        Map<String, String> props = DatabaseUrl.toSpringProperties("postgres://u:p@host:6543/db");

        assertThat(props).containsEntry("spring.datasource.url", "jdbc:postgresql://host:6543/db?sslmode=require");
    }

    @Test
    void prefiereLaConexionDirecta() {
        Map<String, String> env = Map.of(
                "NETLIFY_DATABASE_URL", "postgresql://u:p@pooler/db",
                "NETLIFY_DATABASE_URL_UNPOOLED", "postgresql://u:p@directa/db");

        assertThat(DatabaseUrl.resolve(env::get).get("spring.datasource.url")).startsWith("jdbc:postgresql://directa/db");
    }

    @Test
    void sinVariablesNoCambiaNada() {
        assertThat(DatabaseUrl.resolve(name -> null)).isEmpty();
    }

    @Test
    void rechazaUrlsQueNoSonDePostgres() {
        assertThatIllegalArgumentException().isThrownBy(() -> DatabaseUrl.toSpringProperties("mysql://u:p@host/db"));
    }
}
