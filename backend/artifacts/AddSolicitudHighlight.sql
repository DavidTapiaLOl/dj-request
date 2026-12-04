START TRANSACTION;
ALTER TABLE solicitudes ADD is_highlighted boolean NOT NULL DEFAULT FALSE;

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261203031630_AddSolicitudHighlight', '10.0.12');

COMMIT;

