package es.eclipse.backend;

import es.eclipse.backend.config.DatabaseUrl;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class EclipseBackendApplication {

    public static void main(String[] args) {
        DatabaseUrl.apply(); // Netlify DB: NETLIFY_DATABASE_URL -> spring.datasource.*
        SpringApplication.run(EclipseBackendApplication.class, args);
    }
}
