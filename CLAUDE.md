# 마니또 웹앱 — 작업 규칙 (CLAUDE.md)

## 프로젝트
- 초등 교실용 마니또 웹앱. 단일 `index.html`(GitHub Pages) + 저장소(local; 학생 연결은 P2P).
- 원본은 `tools/src/`. **`index.html`은 직접 고치지 않고** `python3 tools/build.py`로 만든다.
- 모든 화면 문구는 초등학생·교사가 바로 이해하는 자연스러운 한국어.

## 고정 규칙 (사용자 요청)
1. 새 앱은 시작 시 배우자교실 로고 인트로 + 로고 배지 + 💬 오류 신고·건의(통합 의견함) — `bwj-brand.js`, `BWJ.init({ game, ver })`.
2. README.md 맨 위에 「게임하러 가기」 배포 주소를 둔다. 주소가 바뀌면 같이 고친다.
3. 화면 UI 겹침 금지: 로고 배지는 오른쪽 아래에 고정 → 앱 하단 여백(`#app` padding-bottom)을 배지 높이 이상으로 유지, 탭줄·버튼을 오른쪽 아래에 두지 않는다. 5가지 화면 크기에서 확인.
4. 게임·앱 작업은 ① 모호하면 코딩 전에 질문 ② 맹목적 동의 금지(구조적 리스크만 짚기) ③ 실행 검증 ④ 끝에 [Lessons Learned].

## 구조 요약
- `qrcode.js`: QR 생성 라이브러리(qrcode-generator, MIT, 외부 서비스 없이 `qrSvg()`로 SVG 생성). 입장 주소는 `joinLink(code)` = `?c=반코드`(반 코드만 담고 PIN 등 비밀은 넣지 않는다).
- `logic.js`: 화면과 무관한 순수 함수(매칭·신호등·시상·명단 파싱). `node tools/test/logic.test.js`로 시험.
- `store.js`: `local` 어댑터(교사 PC 저장). `p2p.js`의 클라이언트 어댑터가 같은 메서드를 가진다(`putStudents`=신규, `patchStudents`=부분 수정).
- `app-*.js`: core(상태·홈·데모) / teacher / student / record(4원칙 기능: 체크·일지·알아가기·주간 진행표, `recordAction`) / finale / init(이벤트). 한 IIFE 안에서 이어 붙는다.
- 데이터: `classes/{id}` + `students` · `blacklists` · `logs` 하위 컬렉션 (명세의 스키마 + `reportKind`, `by`, `activatedAt`, `dailyMission` 필드 추가).

## [Lessons Learned]
- 비밀(마니또 이름)은 DOM에 미리 넣지 않는다. 가림 처리(blur)만으로는 개발자 도구로 보인다 → 3초 홀드 후에만 텍스트를 넣고, 손을 떼면 즉시 지운다.
- 입력칸에 포커스가 있으면 실시간 갱신을 보류하되, 방금(1.5초) 버튼을 눌렀다면 바로 그린다(태블릿은 버튼을 눌러도 입력 커서가 남음).
- 같은 학생 문서를 학생·교사가 동시에 쓴다 → 수정은 항상 `patchStudents`(변경 필드만 병합), `putStudents`는 신규 생성에만.
- 공개 화면(TV)에는 「0번」 같은 부정적 숫자·꼴찌 순위를 쓰지 않는다. 중립 문구를 쓴다.
- `scale` 애니메이션이 블록 요소를 가로로 넘치게 한다 → 카드에 `overflow-x: clip`.
- 매칭이 "없다"와 "못 찾았다"는 구분할 수 없다 → 같은 안내(조건 줄이기·완전 무작위로 바꾸기)를 준다.
- 다시 뽑으면 이전 활동 기록의 「마니또→대상」이 어긋난다(미해결, RISKS.md E).
- 라디오·체크 선택은 렌더 때 사라진다 → `change` 이벤트로 `U`에 저장해 두었다가 복원.
- 샌드박스에서는 Firebase·github.io에 접속할 수 없다 → 실연결 시험은 내장 브라우저로 배포 주소에서 한다. 2026-12-15 실연결 확인: 반 생성·학생 추가·콘솔 반영·반 삭제 OK(프로젝트 manitto-ce33c, asia-northeast3, 규칙 게시됨). 학생 기기 로그인·30명 동시 접속은 아직 미검증.
- GitHub Pages는 JS를 약 10분 캐시한다 → `firebase-config.js`를 바꾼 직후 옛 값이 보이면 `fetch(..., {cache:'reload'})` 후 새로고침. 학생 태블릿도 같은 이유로 늦게 반영될 수 있다.
- [방향 변경 2026-12-15] 학생 개인정보는 내 서버에 두지 않는다 → 담임 PC가 저장소(IndexedDB)가 되고 학생 태블릿은 WebRTC(PeerJS)로 직접 연결, 기록은 반 만들 때 고른 기간(7/14/30일) 뒤 담임 PC에서 삭제. 학교 일과시간·학교 안에서만 사용(집 접속 불필요). Firebase 클라우드 모드는 제거 예정. 순서: 0)`p2p-test.html`로 학교망 연결 시험 → 1)P2P 어댑터 → 2)보관기간 → 3)백업·지금 삭제 → 4)Firebase 제거. 단계 0 결과 전에는 앱 본체를 바꾸지 않는다. → [2026-12-16 사용자 지시로 해제] P2P 어댑터·보관기간 구현함(아래 [P2P]). Firebase 제거·학교망 시험(`p2p-test.html`)은 아직.
- PeerJS 무료 서버는 한 번 15초 넘게 등록이 안 된 적이 있다(간헐적) → 시험·앱 모두 시간 초과 안내와 재시도를 둔다. 학생 창이 닫혀도 연결이 바로 끊김으로 잡히지 않는다 → 핑·퐁 8초 무응답을 "응답없음"으로 본다.
- 샌드박스는 IPv6 미지원 → 로컬 PeerServer는 `host:'127.0.0.1'`로 띄운다.
- QR 입장은 '반 공통 QR(반 코드만)'로 확정. 학생별 QR(PIN 포함)은 카드 분실·타인 스캔 위험으로 만들지 않기로 했다. QR·모달은 휴대폰 가로(높이 390)에서 닫기 버튼이 밀려나므로 좌우 배치(`.qrflex`)를 쓴다. 시험: `python3 tools/test/qr.py`(QR을 실제로 읽어 주소 비교).
- Firebase 설정이 들어간 뒤 새 반 만들기 기본값이 클라우드 → 샌드박스 시험은 `cStore=local`을 골라야 한다. e2e는 한 번에 한 번만 돌린다(약 4~5분).
- 학생 명부 표를 긁어 붙이면 칸마다 줄이 바뀐다(「이름↵성별」 또는 「번호↵이름↵성별」) → `parseRoster`는 성별만/번호만 있는 줄이 있으면 낱말을 차례로 읽는 세로 모드로 바꾼다. 한 줄 한 명 형식은 그대로. 머리글(번호·이름·성별)은 건너뛴다. 시험: `node tools/test/logic.test.js`, `python3 tools/test/roster.py`(가상 이름 28명).
- 여러 명을 한꺼번에 지울 때는 매칭 체인을 한 명씩 빼며 누적해서 남은 학생의 대상을 이어 붙인다(한 번에 patch). 지운 학생이 걸린 블랙리스트도 같이 지운다. 선택 체크는 `U.sel`에 두고 `change`에서 저장해야 렌더 뒤에도 남는다.

- [자동 로그인 2026-12-15] 기기 저장 키 `mn_dev`(마지막 방; 학생은 번호·PIN 포함)·`mn_rooms`(교사 방 목록). PIN 잠금 반은 `mn_dev`를 저장하지 않는다. 방이 삭제되면 `forgetDevice`. 다른 반 QR이면 탭 세션을 버린다. (위험 버튼마다 PIN 묻기는 만들지 않았다: 열 때 PIN + 잠그고 나가기만.)
- 선생님 참여자는 `{id:'teacher', number:0, isTeacher:true}` 학생형 기록 → 화면은 항상 `numTxt(s)`로 쓰고 통계·시상은 `isTeacher` 제외, 목록은 `pupilList()`.
- 4원칙 기능은 `settings.features{check,obs,know,guide}` 스위치(기본 꺼짐, 누르면 즉시 저장). 체크는 하루 1문서 `ck_<학생>_<날짜>`(항목별 `ck_<id>` 횟수, 항목별 하루 한도), 알아가기는 `kn_<학생>`(`k_<키>`), 일지는 `type:'obs'`. 학생 화면에는 자기 기록만 보인다(단, 현 구조에서는 기술적으로 기기에 모든 로그가 내려온다 → P2P 개편 때 해결).
- 연타 대비: 체크는 `U_ck` 임시 카운트를 먼저 올린 뒤 저장한다(클라우드 지연 중에도 한도 초과 방지). 테스트에서 같은 버튼 변수를 재사용하면 다시 그린 뒤 떨어진 요소라 클릭이 무시된다 → 매번 `querySelector`로 새로 찾는다.
- 글꼴은 경기천년제목 M(woff 원본, OFL, 크레딧 표시 필수). 글꼴 파일을 줄이거나 고치지 않는다. 이모지는 시스템 글꼴로 대체된다.
- 시험 서버는 반드시 `ThreadingTCPServer`(단일 스레드는 keep-alive에서 멈춤). 새 시험: `autologin.py`, `teacher.py`, `record.py`.
- 시험에서 활동을 시험하려면 반 상태를 `active`로 올려야 한다(`setStatus`), 안 그러면 학생 버튼이 비활성(`canAct`).
- [로그인 방식 2026-12-15] `settings.loginMode`: `device`(번호만, 새 반 기본)·`own`(학생이 직접 4자리)·`given`(옛 방식, 값이 없으면 given). device는 학생 문서 `deviceId`(기기 `mn_did`)를 먼저 쓴 기기가 점유하고, 쓴 뒤 다시 읽어 내 값인지 확인해 동시 경쟁을 거른다. 기기가 풀린 뒤 다른 기기가 차지하면 옛 기기는 구독에서 로그아웃. own은 빈 `pin`을 처음 쓴 사람이 정한다. 교사 PIN은 선택: `teacherPinHash`가 빈 문자열이면 반 코드 로그인 불가(「내 반」 또는 `recoveryHash`로만). 복구 코드는 해시만 저장하고 생성 직후 한 번만 보여 준다. 반 코드는 학생도 알므로 PIN 없는 반의 코드 로그인은 반드시 막는다.
- 시험에서 예전 방식(PIN 카드)을 쓰려면 반 만들 때 `cLogin=given`을 골라야 한다. 새 시험: `login.py`(번호만·직접·복구 코드·기기 풀기).
- [이름 확인 2026-12-16] `settings.askName`(새 반 기본 true, 값이 없는 옛 반은 꺼짐). 번호로 학생을 찾은 뒤 `normName`(NFC·공백 제거) 비교, 틀리면 올바른 이름을 알려 주지 않고 `failLock`. 이름 검사는 참여 상태 안내보다 먼저 한다(빠짐 상태 노출 방지). 이름은 친구들도 아는 정보 → 보안이 아니라 실수 방지용. 예전 방식 시험은 `#cAskName`을 끄고 만든다.

- [P2P 2026-12-16] 새 반 기본 저장은 `cls.net='p2p'`(교사 PC `local` 어댑터 + `p2p.js`의 호스트가 학생과 PeerJS로 연결, 호스트 id `mnbwj-<반코드>`). 호스트가 로그인(번호·이름·기기·직접 PIN)과 쓰기를 판단한다: 학생에게는 `viewFor`로 거른 상태만(교사 해시·블랙리스트·남의 대상 제외) 보내고, 쓰기는 허용 목록(`putLog` 본인 것·종류·단계, `patchLog` 본인 것, `patchStudents` 본인의 `deductionNotes/finalGuessId/lastSeenAt`)만 통과, 나머지는 거절. 공개 전 `mission/letter`는 받는 학생에게도 보내지 않는다. 시험: `python3 tools/test/p2p.py`(자체 PeerServer, `window.MN_PEER_OPT`로 주소 덮어쓰기, `window.__mn` 시험용 훅은 이때만).
- [P2P 한계] 교사 화면을 켜 둔 동안만 학생 연결. 끊김은 학생 배너(S6)로 알리고 1.5초×1.6ⁿ(최대 10초) 자동 재연결. 호스트 `bye`는 치명 오류가 아니라 재연결. 교사 PC 저장소를 지우면 반이 사라짐(백업 없음). 학교망의 WebRTC·PeerJS 서버 허용 여부와 학생 30명 동시 접속은 미검증.
- [보관기간] `keepDays`는 「마지막 활동 뒤 N일」(`createdAt/lastActiveAt/로그/학생 lastSeenAt` 중 최신). `purgeExpired()`가 시작 때 지움. 교사 화면은 1시간마다 `lastActiveAt` 갱신.
- [쪽지] `noteMode`('flagged' 기본/'all'/'none'; 옛 `requireApproval`은 all). 자동 판정은 `MN.noteApproved`→`noteFlag`(금칙어·숫자 3개 이상·연락 유도·자음 연속). 호스트도 같은 함수로 `isApproved`를 정해 학생이 값을 속일 수 없다.
- [보태기 `app-extra.js`] 사용법 안내(`mn_tour_s/t` 기기 저장, 자동 시험에서는 `navigator.webdriver`면 건너뜀, 시험에서 보려면 `mn_tour_test`), 처음 시작(`mn_t1_<반>`), 접속 현황(`lastSeenAt`: P2P는 호스트가, 그 외는 학생 기기가 60초 간격으로 기록), 덜 받은 친구(최근 4일·순위 없음), 한 줄 소감(`type:'feel'`, 학생당 1개를 고쳐 씀·선생님만), 마음 편지(`features.gift`, `type:'letter'`, 공개 단계에서만 받는 학생에게 전달). 시험: `extra.py`, `overlap.py`(5가지 크기 겹침).
- 변수 이름 충돌 주의: 앱 JS는 한 IIFE로 이어 붙으므로 새 파일의 최상위 `let/const`는 기존 이름과 겹치면 전체가 깨진다(`lastTouch` 사례) → 빌드 뒤 `node --check`로 확인.
- 명단 표 이름 칸에 접속 상태 줄이 붙어 시험은 첫 줄만 읽는다(`roster.py`).
- [Firebase 제거 2026-12-16] 사용자 결정으로 클라우드 저장 선택지·`MNS.firebase`·`firebase-config.js`·`firestore.rules`를 없앴다(학생 이름이 인터넷 서버에 올라가지 않게). 옛 `store:'cloud'` 방은 열리지 않고 안내 후 정리된다. Firebase 콘솔의 옛 프로젝트(manitto-ce33c)는 선생님이 직접 삭제해야 한다. 되돌리려면 git 기록에서 복원.
- [엑셀 명단] `app-extra.js`의 `rosterFromFile`: .xlsx는 외부 라이브러리 없이 zip을 직접 풀어(`DecompressionStream`) 첫 시트를 읽고, 제목 줄(번호·이름·성별)이 있으면 그 칸을, 없으면 이름·성별 순서로 읽어 기존 `addRoster`에 넘긴다(번호 중복·성별 오류 안내도 그대로). 시험: `xlsx.py`. 양식은 `roster-template.xlsx`(openpyxl로 만든 정적 파일, 둘째 시트는 작성 방법).
- [접속 표시 2026-12-16] 명단에는 「마지막 접속」과 「오늘 안 들어온 친구」만 둔다(실시간 「접속 중」 표시는 사용자 결정으로 뺌). 상단 「📡 N명 연결」은 학교망 연결 확인용이라 유지, 5초 연결 확인은 재연결에 필요해 그대로. 시험: `extra.py`가 「접속 중」 없음을 확인.
