\getenv app_password APP_DB_PASSWORD
CREATE ROLE nataskium_app LOGIN PASSWORD :'app_password';
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
