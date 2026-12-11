-- ProjectHub MariaDB 준비: DB와 계정 만들기 (관리자 계정으로 한 번만 실행)
-- 표는 서버가 처음 뜰 때 db/schema.sql 로 만든다(없는 표만).
CREATE DATABASE projecthub CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'projecthub'@'localhost';            -- 로컬 전용. 비밀번호를 쓰려면 IDENTIFIED BY '...' 후 DB_PASSWORD 환경 변수
GRANT ALL PRIVILEGES ON projecthub.* TO 'projecthub'@'localhost';
