# 마니또 웹앱 — 작업 규칙 (CLAUDE.md)

## 프로젝트
- 초등 교실용 마니또 웹앱. 단일 `index.html`(GitHub Pages) + 저장소 두 종류(local / Firebase Firestore).
- 원본은 `tools/src/`. **`index.html`은 직접 고치지 않고** `python3 tools/build.py`로 만든다.
- 모든 화면 문구는 초등학생·교사가 바로 이해하는 자연스러운 한국어.

## 고정 규칙 (사용자 요청)
1. 새 앱은 시작 시 배우자교실 로고 인트로 + 로고 배지 + 💬 오류 신고·건의(통합 의견함) — `bwj-brand.js`, `BWJ.init({ game, ver })`.
2. README.md 맨 위에 「게임하러 가기」 배포 주소를 둔다. 주소가 바뀌면 같이 고친다.
3. 화면 UI 겹침 금지: 로고 배지는 오른쪽 아래에 고정 → 앱 하단 여백(`#app` padding-bottom)을 배지 높이 이상으로 유지, 탭줄·버튼을 오른쪽 아래에 두지 않는다. 5가지 화면 크기에서 확인.
4. 게임·앱 작업은 ① 모호하면 코딩 전에 질문 ② 맹목적 동의 금지(구조적 리스크만 짚기) ③ 실행 검증 ④ 끝에 [Lessons Learned].

## 구조 요약
- `logic.js`: 화면과 무관한 순수 함수(매칭·신호등·시상·명단 파싱). `node tools/test/logic.test.js`로 시험.
- `store.js`: `local` / `firebase` 어댑터가 같은 메서드를 가진다(`putStudents`=신규, `patchStudents`=부분 수정).
- `app-*.js`: core(상태·홈·데모) / teacher / student / finale / init(이벤트). 한 IIFE 안에서 이어 붙는다.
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
