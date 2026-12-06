# 자기야 메신저 — 최신 운영 소스

최신 소스 기준: ce1ad8601a2d9ba8dd511e009f8a808c33b1369e (Sites v37).

## 포함 기능
1:1 대화, 사진 확대, 음악·문서·동영상(20MB) 첨부, 유튜브/웹 링크 직접 열기 및 별도 버튼, 읽음·알림, 메시지 수정·삭제, 소설 게시. 휴대폰 검증 범위는 기능별로 다르며 링크는 사용자 작동 확인을 받았습니다.

## 실행 구조
Node.js 22.13 이상, pnpm, Vinext/Vite, Cloudflare Worker, D1(DB), R2(BUCKET). `pnpm install` 후 `pnpm dev`. 기존 런타임과 같은 바인딩·환경변수·ChatGPT 인증 연결이 필요합니다. 빈 데이터베이스를 운영 서버에 덮어쓰지 마세요.

## 데이터 보존
이 저장소는 코드입니다. 실제 대화·첨부·소설·세션·비밀번호는 포함하지 않습니다. 기존 서버는 https://energy-ai-mobile-seokbin.spry-hill-0665.chatgpt.site 에 계속 유지됩니다.

## 별도 배포
기존 Next.js/Vercel 프런트엔드 저장소: https://github.com/choiseokbin29/Ssa
현재 Vercel 주소: https://jagiya-messenger.vercel.app
이 저장소로 Vercel 프로젝트의 Git 연결을 변경하지는 않았습니다. 현재 루트는 Cloudflare용 전체 서버 소스이며 그대로 Vercel에 배포할 수 없습니다.

## 공개 저장소용 정리
개인 사진 아이콘은 기본 아이콘으로 대체했고, 태양광 영업 후보 데이터는 빈 배열로 교체했습니다. 의존성 버전 파일은 원본과 함께 유지합니다.
