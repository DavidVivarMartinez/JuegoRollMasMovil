package es.eclipse.backend.service;

import es.eclipse.backend.config.GameContentProperties;
import es.eclipse.backend.config.GameContentProperties.ZoneContent;
import es.eclipse.backend.web.dto.DisplayDtos.ZoneDto;
import es.eclipse.backend.web.dto.DisplayDtos.ZoneItemDto;
import es.eclipse.backend.web.error.NotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

/**
 * Escenarios de la pantalla de mesa. El catálogo sale de game-content.yml y las imágenes van dentro del jar
 * (classpath:escenarios/). La TV solo puede pedir imágenes de TV; la vista de máster, con marcas y pistas, solo el máster.
 */
@Service
public class ZoneService {

    public static final String NORMAL = "normal";
    private static final String FOLDER = "escenarios/";

    private final Map<String, ZoneContent> zones = new LinkedHashMap<>();
    private final Map<String, byte[]> cache = new ConcurrentHashMap<>();

    public ZoneService(GameContentProperties content) {
        for (ZoneContent z : content.zones()) {
            if (z.id() != null && z.id().matches("[a-z0-9_]{1,40}")) {
                zones.put(z.id(), z);
            }
        }
    }

    /** El máster recibe los objetos de cada escenario; la TV, no. */
    public List<ZoneDto> catalog(boolean master) {
        List<ZoneDto> out = new ArrayList<>();
        for (ZoneContent z : zones.values()) {
            List<ZoneItemDto> items = master
                    ? z.items().stream().map(i -> new ZoneItemDto(i.code(), i.name(), i.description(), i.quantity(),
                            i.usable(), i.consumable())).toList()
                    : List.of();
            out.add(new ZoneDto(z.id(), z.name(), z.group(), variants(z), items));
        }
        return out;
    }

    /** Variantes de luz de cada escenario, con {@code normal} siempre la primera. */
    public Map<String, List<String>> variantsById() {
        Map<String, List<String>> out = new LinkedHashMap<>();
        zones.values().forEach(z -> out.put(z.id(), variants(z)));
        return out;
    }

    public byte[] tvImage(String id, String variant) {
        ZoneContent z = zone(id);
        String v = variant == null || variant.isBlank() ? NORMAL : variant;
        if (!variants(z).contains(v)) {
            throw new NotFoundException("Variante no encontrada");
        }
        return load(NORMAL.equals(v) ? id + "_tv.webp" : id + "_" + v + "_tv.webp");
    }

    public byte[] masterImage(String id) {
        zone(id);
        return load(id + "_master.webp");
    }

    private ZoneContent zone(String id) {
        ZoneContent z = id == null ? null : zones.get(id);
        if (z == null) {
            throw new NotFoundException("Escenario no encontrado");
        }
        return z;
    }

    private static List<String> variants(ZoneContent z) {
        List<String> out = new ArrayList<>();
        out.add(NORMAL);
        for (String v : z.variants()) {
            if (v != null && v.matches("[a-z0-9_]{1,20}") && !out.contains(v)) {
                out.add(v);
            }
        }
        return out;
    }

    private byte[] load(String file) {
        return cache.computeIfAbsent(file, f -> {
            ClassPathResource res = new ClassPathResource(FOLDER + f);
            if (!res.exists()) {
                throw new NotFoundException("Imagen no encontrada");
            }
            try (InputStream in = res.getInputStream()) {
                return in.readAllBytes();
            } catch (IOException e) {
                throw new UncheckedIOException(e);
            }
        });
    }
}
