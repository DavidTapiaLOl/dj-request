START TRANSACTION;
ALTER TABLE salas ADD dj_message character varying(300);

INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion")
VALUES ('20261203035053_AddRoomDjMessage', '10.0.12');

COMMIT;

