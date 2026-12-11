CREATE TABLE IF NOT EXISTS users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(254) NOT NULL UNIQUE,
  name VARCHAR(40) NOT NULL,
  pw_hash VARCHAR(100) NOT NULL,
  created_at VARCHAR(30) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- 개발 단계 로컬 관리자 모드(ADM-004): 고정 시스템 계정 표시. 이 행은 로그인·세션 발급이 항상 거부된다.
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_system BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE IF NOT EXISTS sessions (
  token_hash VARCHAR(64) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at BIGINT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS projects (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  proj_key VARCHAR(5) NOT NULL,
  name VARCHAR(100) NOT NULL,
  short_name VARCHAR(40) NOT NULL DEFAULT '',
  profile LONGTEXT NOT NULL,
  created_at VARCHAR(30) NOT NULL,
  CONSTRAINT uq_proj_key UNIQUE (user_id, proj_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS issues (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  num INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  type VARCHAR(10) NOT NULL,
  status VARCHAR(10) NOT NULL,
  priority VARCHAR(10) NOT NULL,
  assignee VARCHAR(40) NOT NULL,
  sprint VARCHAR(20),
  description VARCHAR(5000) NOT NULL,
  sort_pos INT NOT NULL,
  created_at VARCHAR(30) NOT NULL,
  updated_at VARCHAR(30) NOT NULL,
  CONSTRAINT uq_issue_num UNIQUE (project_id, num)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE INDEX IF NOT EXISTS idx_issues_project ON issues(project_id, sort_pos);

-- 뉴스 자동 수집 (research/news-pipeline.md §2). 기사 본문은 저장하지 않는다: summary 는 140자 이하.
CREATE TABLE IF NOT EXISTS news_items (
  id VARCHAR(16) PRIMARY KEY,
  source_id VARCHAR(20) NOT NULL,
  src VARCHAR(40) NOT NULL,
  title VARCHAR(300) NOT NULL,
  url VARCHAR(600) NOT NULL,
  url_key VARCHAR(600) NOT NULL UNIQUE,
  summary VARCHAR(200) NOT NULL DEFAULT '',
  cat VARCHAR(10) NOT NULL,
  published_at VARCHAR(30) NOT NULL,
  fetched_at VARCHAR(30) NOT NULL,
  title_key VARCHAR(200) NOT NULL,
  cluster_id VARCHAR(16) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE INDEX IF NOT EXISTS idx_news_pub ON news_items(published_at);
CREATE INDEX IF NOT EXISTS idx_news_cluster ON news_items(cluster_id);
CREATE TABLE IF NOT EXISTS news_keywords (
  news_id VARCHAR(16) NOT NULL REFERENCES news_items(id) ON DELETE CASCADE,
  keyword VARCHAR(30) NOT NULL,
  score INT NOT NULL,
  PRIMARY KEY (news_id, keyword)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS news_source_status (
  source_id VARCHAR(20) PRIMARY KEY,
  last_ok_at VARCHAR(30),
  last_try_at VARCHAR(30),
  fail_count INT NOT NULL DEFAULT 0,
  last_error VARCHAR(60),
  etag VARCHAR(200),
  last_modified VARCHAR(60),
  body_hash VARCHAR(64)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 제안 반복 방지(news-cluster-spec §4): 사용자별로 어떤 뉴스 묶음을 제안·생성했는지만 기록한다(제안 내용·대화는 저장하지 않음).
-- cluster_id 에 외래키를 걸지 않는다: 뉴스는 14일 뒤 지워지지만 이 기록은 깨지지 않아야 한다.
CREATE TABLE IF NOT EXISTS proposal_seen (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cluster_id VARCHAR(16) NOT NULL,
  status VARCHAR(10) NOT NULL,
  at VARCHAR(30) NOT NULL,
  PRIMARY KEY (user_id, cluster_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 설계 에이전트(T-23, design-agent-spec §5): 프로젝트별 설계 저장. 상태 generating|draft|approved|discarded|superseded|failed.
-- 프로젝트당 approved 는 최대 1개(새 승인 시 이전은 superseded), draft 도 최대 1개. content 는 서버가 검증·정규화한 JSON 이고 content_hash 는 그 SHA-256.
CREATE TABLE IF NOT EXISTS project_designs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  version INT NOT NULL,
  status VARCHAR(12) NOT NULL,
  content LONGTEXT,
  content_hash VARCHAR(64),
  input_hash VARCHAR(64) NOT NULL,
  prompt_version VARCHAR(16) NOT NULL,
  schema_version VARCHAR(8) NOT NULL,
  created_at VARCHAR(30) NOT NULL,
  approved_at VARCHAR(30)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- T-26: 제안 입력 묶음 보관(채점용). 기본은 저장 안 함(app.llm.save-proposal-input). 사용자·링크·nonce 없음, 보관 기간이 지나면 지운다.
CREATE TABLE IF NOT EXISTS proposal_inputs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  created_at VARCHAR(30) NOT NULL,
  clusters LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- T-29: 승인 소진(실행기는 승인된 설계를 1회만 쓴다, 재실행은 재승인) + 실행 기록(본문·경로·파일 내용 없음)
ALTER TABLE project_designs ADD COLUMN IF NOT EXISTS consumed INT DEFAULT 0 NOT NULL;
ALTER TABLE project_designs ADD COLUMN IF NOT EXISTS approved_by VARCHAR(8);   -- D-93: user | afk(AI 자동 승인)
CREATE TABLE IF NOT EXISTS exec_runs (
  id VARCHAR(32) PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id BIGINT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  design_id BIGINT NOT NULL,
  status VARCHAR(12) NOT NULL,
  stopped_reason VARCHAR(20),
  calls INT DEFAULT 0 NOT NULL,
  files INT DEFAULT 0 NOT NULL,
  started_at VARCHAR(30) NOT NULL,
  finished_at VARCHAR(30)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- T-37(PI-3): 경고·폐기 개수(범주별 숫자만, 내용 없음. 예 "danger=2,secret=1"). 새로 고친 뒤에도 리뷰 화면이 경고 목록을 다시 보여 주려고 저장한다.
ALTER TABLE exec_runs ADD COLUMN IF NOT EXISTS warnings VARCHAR(300) DEFAULT '' NOT NULL;
ALTER TABLE exec_runs ADD COLUMN IF NOT EXISTS dropped VARCHAR(300) DEFAULT '' NOT NULL;
-- D-89·D-90: 설계 → PAAP 작업 명세 내보내기 기록(감사용). 설계 id·contentHash·시각만, 명세 본문은 저장하지 않는다.
CREATE TABLE IF NOT EXISTS design_handoffs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  design_id BIGINT NOT NULL REFERENCES project_designs(id) ON DELETE CASCADE,
  content_hash VARCHAR(64) NOT NULL,
  created_at VARCHAR(30) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- F-6(D-92): PAAP Execution 결과 자동 반영. 토큰은 비밀이 아니라 오배달·재생 구분용(인증 아님). 허용 목록(소문자)·대상 폴더 이름·작업 ref 는 내보낼 때 서버가 고정한다.
ALTER TABLE design_handoffs ADD COLUMN IF NOT EXISTS token VARCHAR(24) DEFAULT '' NOT NULL;
ALTER TABLE design_handoffs ADD COLUMN IF NOT EXISTS allow_list VARCHAR(8000) DEFAULT '' NOT NULL;
ALTER TABLE design_handoffs ADD COLUMN IF NOT EXISTS target_name VARCHAR(60) DEFAULT '' NOT NULL;
ALTER TABLE design_handoffs ADD COLUMN IF NOT EXISTS task_refs VARCHAR(400) DEFAULT '' NOT NULL;
-- 승인(approve) 때 설계 이슈 ref ↔ 보드 이슈. kind: new(이때 새로 만든 이슈, 자동 적용 대상) | existing(기존 이슈 연결) | title(제목이 같아 건너뛴 이슈). new 만 자동 적용(H2).
CREATE TABLE IF NOT EXISTS design_issue_links (
  design_id BIGINT NOT NULL REFERENCES project_designs(id) ON DELETE CASCADE,
  ref VARCHAR(8) NOT NULL,
  issue_id BIGINT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
  kind VARCHAR(8) NOT NULL,
  PRIMARY KEY (design_id, ref)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- 결과 파일 반영 기록(note·명령 본문은 저장하지 않는다). state: pending(확인 대기) | applied | undone.
CREATE TABLE IF NOT EXISTS design_handoff_results (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  handoff_id BIGINT NOT NULL REFERENCES design_handoffs(id) ON DELETE CASCADE,
  file_sha256 VARCHAR(64) NOT NULL,
  result_status VARCHAR(10) NOT NULL,
  state VARCHAR(10) NOT NULL,
  mode VARCHAR(8) NOT NULL,
  reasons VARCHAR(300) DEFAULT '' NOT NULL,
  created_at VARCHAR(30) NOT NULL,
  applied_at VARCHAR(30),
  CONSTRAINT uq_handoff_result UNIQUE (handoff_id, file_sha256)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS design_handoff_result_items (
  result_id BIGINT NOT NULL REFERENCES design_handoff_results(id) ON DELETE CASCADE,
  ref VARCHAR(8) NOT NULL,
  issue_id BIGINT,
  link_kind VARCHAR(8),
  claimed VARCHAR(6) NOT NULL,
  from_status VARCHAR(10),
  to_status VARCHAR(10)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
