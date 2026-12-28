# 🌐 빅게임 — 독립 웹 배포 패키지 (`work/biggame-web/`)

피클(Pickle) 앱이 **없는** 친구도 카카오톡 링크 **`https://<배포주소>/?room=QL2X`** 하나로
바로 실시간 멀티플레이 할 수 있도록 《빅게임》(원본 `apps/neon-board/`)을 단일 Flask 서버로 패키징한 배포판입니다.

- 원본 `apps/neon-board/` 는 **한 글자도 수정하지 않았습니다.**
- 이 폴더 전체가 배포 저장소의 루트가 되도록 구성했습니다. (`app.py`, `index.html`, `css/`, `js/`, `game_*.py` 가 루트에 있음)

---

## 1. 구성 파일

| 파일 | 역할 |
|---|---|
| `app.py` | Flask 백엔드 + **정적 파일 서빙(`/` → index.html, `/css/*`, `/js/*`) + CORS + `X-Client-Id` 식별 + `/healthz`** |
| `js/core.js` | 브라우저 UUID(`localStorage.nb_client_id`) → 모든 API 호출에 `X-Client-Id` 헤더 · `/api/load` 카탈로그 로드 · `?room=코드` 자동 입장 · `NB.inviteUrl()` |
| `js/room.js` | 초대 시트/공유 문구에 `현재 웹 주소/?room=코드` 자동 포함 |
| `js/lobby.js` | `joinRoom()` 이 Promise 를 돌려주어 자동 입장 성공/실패 처리 |
| `js/game_shell.js` | 방에서 나갈 때(`goLobby`) 주소창의 `?room=` 정리 |
| `js/text_ko.js` | 초대 문구에 링크 줄 추가(`msgLinkPrefix`) · 피클 전용 안내 문구를 웹용으로 교체 |
| `requirements.txt` | `Flask==3.1.3`, `gunicorn==23.0.0` |
| `Procfile` | `web: gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 8` |
| `render.yaml` | Render Blueprint — 무료(`plan: free`) Web Service 1개, 싱가포르 리전, 헬스체크 `/healthz` |
| `tests/test_web.py` | 로컬 구동 검증 47개 (Flask 테스트 클라이언트) |
| `tests/js_logic_check.py` | JS 29개 파일 문법 검사 + 웹 어댑터 로직 단위 실행 20개 (QuickJS, 선택) |
| `.gitignore` | `__pycache__/`, `*.pyc`, `*.db*` 제외 |

---

## 2. 동작 방식

### 2-1. 플레이어 식별 (`ident()`)
```
우선순위: X-User(피클 앱이 넣어 주는 신뢰 헤더)  →  X-Client-Id(독립 웹 브라우저)  →  기존 guest 폴백(player_id)
```
- 브라우저는 첫 방문 때 `crypto.randomUUID()` 로 UUID 를 만들어 `localStorage.nb_client_id` 에 영구 저장하고, 모든 `fetch` 에 `X-Client-Id: <uuid>` 헤더를 붙입니다. (`js/core.js` 의 `NB.api`)
- 서버 `ident()` 는 이를 `web:<uuid>` 라는 플레이어 ID 로 사용합니다.
  - **새로고침·재방문 → 같은 UUID → 같은 사람** (닉네임·전적·방 좌석 유지)
  - **다른 친구 기기 → localStorage 가 비어 있어 다른 UUID → 완전히 다른 사람**
  - `localStorage` 가 막힌 사생활 보호 모드에서는 `sessionStorage` 로 폴백(탭을 닫으면 새 사람이 됨)
- 피클 앱(미니앱)과 동일한 서버 코드라 `X-User` 가 오면 예전처럼 그대로 동작합니다.

### 2-2. `?room=XXXX` 자동 입장 (`js/core.js` `NB.applyInviteFromUrl`)
1. 페이지 로드(boot) 후 주소의 `room` 파라미터를 읽어 대문자 4자리로 정규화 (URLSearchParams 없으면 정규식 폴백)
2. 로비 코드 입력칸(`#join-code`)에 채우고 `NB.joinRoom(code)` 호출 → 서버 `POST /api/room/<CODE>/join` → 바로 대기방(게임 중이면 게임 화면)으로 이동
3. 입장 성공 시 `?room=` 파라미터는 유지 → **새로고침해도 같은 방으로 자동 재입장** (서버 join 은 멱등이라 좌석 중복 없음)
4. 방에서 나가면(`goLobby`) `history.replaceState` 로 `?room=` 제거, 없는 방·실패 시에도 파라미터 정리
5. 형식이 틀린 코드(2~3글자 등)는 무시

### 2-3. 초대 문구 (`js/room.js` `inviteMessage` + `NB.inviteUrl`)
현재 페이지 주소를 기준으로 링크를 자동 생성하므로(로컬 `http://localhost:5057`, Render `https://biggame-web.onrender.com`, 하위 경로 배포 모두 OK) 도메인을 하드코딩하지 않았습니다.
```
《빅게임》 같이 하자! 방 코드: QL2X
👉 링크 누르면 바로 입장: https://biggame-web.onrender.com/?room=QL2X
```
- `초대` 버튼 시트의 문구/공유(`navigator.share`)가 위 문구를 그대로 사용
- 안내 문구도 "링크를 복사해 카카오톡으로 보내면 / 친구는 누르는 순간 이 방에 바로 들어와요!" 로 교체 (원본의 '피클 앱 ⋯ → 공유' 안내 제거)

### 2-4. 한 프로세스 구동
- 정적 파일·API 모두 Flask 하나(`/`, `/index.html`, `/css/<path>`, `/js/<path>`, `/api/*`, `/healthz`)
- **반드시 `--workers 1`** : SQLite 파일 + 이모티콘 메모리 버퍼(`_EMOTES`, `_EMOTE_LAST`)를 같은 프로세스가 공유해야 정합성이 맞음. 동시성은 `--threads 8` 로 처리
- CORS: `Access-Control-Allow-Origin: *`, 허용 헤더 `Content-Type, X-Client-Id, X-User, X-User-Role, X-Guest-Id`, `OPTIONS` 프리플라이트 응답 포함

---

## 3. 로컬 실행

```bash
cd work/biggame-web
pip install -r requirements.txt
python3 app.py                     # http://localhost:5057  (PORT 환경변수로 변경 가능)
# 또는 배포와 같은 명령
gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 8 --timeout 60
```
- 데이터베이스: `DATA_DIR` 환경변수(기본 = 이 폴더)에 `neon_board.db` 자동 생성
- 확인: `http://localhost:5057/`, `http://localhost:5057/?room=ABCD`

## 4. 테스트

```bash
python3 work/biggame-web/tests/test_web.py        # 47개 검사 (임시 DATA_DIR 사용, 원본/패키지 DB 건드리지 않음)
# 선택: JS 로직 검사 (pip install quickjs 필요)
python3 work/biggame-web/tests/js_logic_check.py  # 문법 29파일 + 로직 20개
```
`test_web.py` 는 Flask 테스트 클라이언트로 다음을 확인합니다.
1. 정적: `/` 200 text/html, `index.html` 이 참조하는 CSS 14 · JS 29 = 43개 전부 200, `js/core.js`·`css/theme.css` 200, 없는 파일 404
2. CORS 헤더·OPTIONS 프리플라이트·`/healthz`·`/api/load`(게임 15종)
3. `X-Client-Id` 별 프로필 id `web:<uuid>` 분리 · 같은 UUID 새로고침 유지 · `X-User` 우선 · guest 폴백 유지
4. 방 생성(A) → 다른 UUID(B) 입장(좌석 1·pid 분리) → 방장이 아닌 시작 거부 → A 시작 → 원카드 손패 7장
5. 원카드 동기화: 제3자 거부, 차례 아닌 쪽 거부, 차례 쪽 카드 뽑기 → 양쪽 seq/덱/손패/차례 일치, 상대 손패 비공개
6. 이모티콘 😂 전송·1초 쿨다운 429·B 폴링에 도착(A pid·seat 0), B 퀵채팅 '한 판 더!' → A 폴링에 도착
7. `/?room=CODE` 200 · 같은 사람 재입장 시 좌석 유지 · 없는 방 404

---

## 5. 다음 배포 단계 (GitHub → Render)

1. **GitHub 저장소 만들기 + push** — 이 폴더(`work/biggame-web/`)의 **안쪽 내용물**을 저장소 루트로 올립니다.
   ```bash
   cd work/biggame-web
   git init -b main
   git add .
   git commit -m "빅게임 독립 웹 배포판 (Render 무료)"
   gh repo create biggame-web --public --source=. --remote=origin --push   # 비공개로 하려면 --private
   ```
   (저장소는 **public** 이면 Render 무료 플랜에서 가장 간단합니다. 비공개도 유료 아님 플랜에서 연결 가능하지만 GitHub App 권한 승인이 필요합니다.)
2. **Render 연결** — 둘 중 하나:
   - **Blueprint(권장)**: Render 대시보드 → *New +* → *Blueprint* → 저장소 선택 → `render.yaml` 자동 인식 → **Apply**. 서비스명 `biggame-web`, 플랜 Free, 리전 Singapore, 헬스체크 `/healthz`.
   - **수동 Web Service**: *New +* → *Web Service* → 저장소 선택 → Runtime `Python 3` · Build Command `pip install -r requirements.txt` · Start Command `gunicorn app:app --bind 0.0.0.0:$PORT --workers 1 --threads 8 --timeout 60` · Instance Type **Free** · Health Check Path `/healthz`
3. **배포 확인**: `https://biggame-web.onrender.com/healthz` → `{"app":"biggame-web","ok":true,...}` · `/` 화면 표시
4. **실제 멀티 확인**: 폰 2대(또는 일반+시크릿 창)에서 방 생성 → `초대` 문구의 `https://.../?room=코드` 링크를 다른 기기로 열어 자동 입장 → 시작 → 카드/이모티콘 동기화 확인
5. **그다음에** 실제 `https://...` URL 을 피클 미니앱 `apps/neon-board` 의 `초대` 공유 버튼(문구에 웹 링크 포함)에 반영 — 이번 작업 범위에서는 **원본을 수정하지 않았으므로 아직 반영하지 않음**

### 무료 플랜 참고
- 15분간 요청이 없으면 인스턴스가 잠들고, 다음 첫 접속 시 깨어나는 데 **30~60초** 걸릴 수 있습니다(그 뒤는 정상 속도). 친구에게 "처음에 좀 느릴 수 있어" 안내하면 좋습니다.
- 무료 인스턴스 파일시스템은 **임시(ephemeral)**: 재배포·재시작 시 `neon_board.db`(방·전적)가 초기화됩니다. 진행 중 방은 어차피 메모리/DB 임시 데이터라 무료 용도에 충분합니다.
- `render.yaml` 의 `plan: free`, workers 1 규칙을 바꾸지 마세요.
