/* ===== Firebase 연결 설정 (선택) =====
   학생들이 각자 태블릿으로 들어와 선생님 화면과 "실시간"으로 연동하려면 아래 값을 채워 주세요.
   채우지 않으면 앱은 「이 기기에만 저장」 모드로 동작해요 (데모·시험·라이트 모드 연습용).
   값 얻는 법은 README.md 의 「Firebase 연결하기」를 따라 하세요.

   ※ 이 값(apiKey 등)은 비밀번호가 아니라 "주소표" 같은 공개 값이에요. GitHub에 올려도 괜찮아요.
      진짜 보안은 firestore.rules(보안 규칙)가 맡아요. */
window.MANITTO_FIREBASE = {
  apiKey: "AIzaSyAJmpYhFQPJEwNsrKULCs3KUy5gLFNz6Do",
  authDomain: "manitto-ce33c.firebaseapp.com",
  projectId: "manitto-ce33c",
  storageBucket: "manitto-ce33c.firebasestorage.app",
  messagingSenderId: "855744591126",
  appId: "1:855744591126:web:113dc290967d714fb04c37"
};
/* 예시 (본인 값으로 바꿔서 위 줄 대신 쓰세요):
window.MANITTO_FIREBASE = {
  apiKey: "AIza...",
  authDomain: "내프로젝트.firebaseapp.com",
  projectId: "내프로젝트",
  storageBucket: "내프로젝트.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef"
};
*/
