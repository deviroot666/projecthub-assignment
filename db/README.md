# db/ — ProjectHub 데이터베이스

| 파일 | 내용 |
|---|---|
| `schema.sql` | 표 정의의 **유일한 원본**. `backend/build.gradle`의 `processResources`가 빌드 때 클래스패스 루트(jar 안 포함)로 복사하고, 서버가 기동할 때 없는 표만 만든다. 이 파일만 고친다(`backend/src/main/resources/`에는 두지 않는다). |
| `init.sql` | MariaDB에 DB(`projecthub`)와 계정을 만든다. 관리자 계정으로 한 번만 실행. |

## MariaDB 준비
```powershell
mariadb -u root -p < db\init.sql
$env:DB_PASSWORD = '<비밀번호>'       # 계정에 비밀번호를 줬다면. 파일에 쓰지 않는다
cd backend; .\gradlew.bat bootRun    # 접속 설정: DB_HOST·DB_PORT·DB_NAME·DB_USER·DB_PASSWORD
```
MariaDB 없이 쓰려면 H2 파일 DB: `.\gradlew.bat bootRun --args="--spring.profiles.active=h2"` (파일은 `backend/data/`, git 밖).

## 기존 H2 데이터를 MariaDB로 옮기기 (일회용)
서버를 끄고(H2 파일 잠금), 빈 `projecthub` DB를 대상으로:
```powershell
cd backend
$env:DB_PASSWORD = '<비밀번호>'
.\gradlew.bat migrateH2 -Ph2file=./data/apphub
```
표마다 원본·대상 행 수를 비교해 다르면 롤백한다. 대상에 이미 행이 있으면 거부한다. 원본 H2는 읽기만 한다.

## 시험 DB
- `gradlew.bat test`는 메모리 H2의 MariaDB 호환 모드(`MODE=MariaDB;DATABASE_TO_LOWER=TRUE`)라 MariaDB가 필요 없다.
- 진짜 MariaDB로 손으로 시험할 때는 운영 DB와 분리해 `projecthub_test` DB를 따로 만들어 쓴다:
  `CREATE DATABASE projecthub_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL PRIVILEGES ON projecthub_test.* TO 'projecthub'@'localhost';`
  그리고 `DB_NAME=projecthub_test`로 서버를 띄운다. 운영 `projecthub` DB는 시험에 쓰지 않는다.
