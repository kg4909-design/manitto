# 중계(TURN) 서버 설정 — 학교망이 직접 연결을 막을 때

## 무엇인가요
학생 태블릿과 선생님 컴퓨터는 보통 서로 직접 연결돼요. 학교 네트워크가 이 직접 연결을 막으면 「직접 연결 시간 초과」가 떠요.
이때 Cloudflare의 중계(TURN) 서버가 중간에서 **암호화된 통신을 그대로 전달**해 줘요. 중계 서버는 내용을 읽을 수 없고, 접속한 기기의 주소 정도만 지나가요. 학생 이름·기록은 서버에 저장되지 않아요.

## 구성
- `tools/ice-worker.js`: 중계 접속 정보(짧게 쓰는 열쇠)를 만들어 주는 작은 서버(Cloudflare Worker). 비밀 값은 여기에만 있어요.
- `tools/src/p2p.js`의 `ICE_URL`: 위 서버 주소. 비어 있으면 중계를 안 쓰고 지금처럼 동작해요. 주소가 있어도 받지 못하면(최대 2.5초 기다림) 기본 설정으로 연결해요.

## 비용
Cloudflare 중계는 매달 1,000GB까지 무료이고 넘으면 1GB에 0.05달러예요. 마니또 한 반의 하루 통신은 몇 MB 수준이라 무료 범위 안이에요.

## 설정 순서 (선생님이 한 번만)
1. Cloudflare 대시보드 → Realtime(또는 Calls) → TURN Server → 만들기. 이름은 `manitto`. 만들면 **Turn Token ID**와 **API Token**이 나와요. API Token은 지금만 보여요.
2. Workers & Pages → 만들기 → Hello World → 이름 `bwj-ice` → 배포 → 「코드 편집」에서 `tools/ice-worker.js` 내용을 붙여 넣고 배포.
3. 그 Worker의 설정 → 변수 및 비밀 → **비밀(Secret)** 두 개 추가: `TURN_KEY_ID`(= Turn Token ID), `TURN_KEY_API_TOKEN`(= API Token) → 배포.
4. 브라우저로 `https://bwj-ice.<계정>.workers.dev/ice`를 열어 `iceServers`가 보이면 성공.
5. 이 주소를 `ICE_URL`에 넣고 빌드·배포. (2026-12-21 적용: https://bwj-ice.kimsky4409.workers.dev/ice — github.io 출처 CORS 허용, UDP/TCP/TLS 중계 후보 확인)

비밀 값(Token)은 채팅·GitHub에 붙이지 않아요. 노출되면 Cloudflare에서 키를 지우고 다시 만들어요.

## 알아둘 것
- Worker 주소를 아는 사람은 열쇠를 받아 갈 수 있어요(허용 웹사이트 검사는 브라우저만 막아요). 열쇠는 6시간만 쓸 수 있고 무료 범위가 넉넉해서 큰 위험은 아니에요. 이상하면 키를 새로 만들어요.
- 학교가 Cloudflare 중계(443/80 포트 포함)까지 막으면 이 방법도 안 돼요. 그때는 라이트 모드를 써요.
- 시험(`tools/test/ice.py`)은 가짜 중계 정보로 「받아 오기·실패해도 연결」만 확인해요. 실제 중계 통과는 학교망에서만 확인할 수 있어요.
