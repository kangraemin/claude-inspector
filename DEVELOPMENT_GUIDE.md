# Claude Inspector 개발 안내

Claude Code가 API에 실제로 보내는 요청을 로컬 프록시로 가로채 보여 주는 Electron 앱이다.
화면은 프레임워크도 번들러도 없는 ES 모듈이라 고치고 새로고침하면 바로 보인다.

## 요청 하나가 지나가는 길

1. `claude`가 `localhost:9090`으로 요청을 보낸다.
2. `main/proxy.js`가 그대로 API에 넘기고, 사본을 `proxy-request`로 화면에 보낸다.
3. 답은 오는 조각마다 바로 돌려주고, 끝나면 `main/sse.js`가 메시지 하나로 조립해 `proxy-response`로 보낸다.
4. `public/js/proxy.js`가 받아 목록과 상세 화면을 고친다.

## 파일 지도

### 메인 프로세스

| 파일 | 하는 일 |
|---|---|
| `main.js` | 앱을 켜고 끄기, 아래 모듈 잇기 |
| `main/window.js` | 창 만들기, 화면으로 메시지 보내기 |
| `main/proxy.js` | 프록시 서버 |
| `main/sse.js` | 스트리밍 응답 조립 |
| `main/session.js` | 같은 대화의 요청 묶기 |
| `main/claude.js` | 분석·조언·대화 때 `claude -p` 부르기, 취소, 횟수 제한 |
| `main/export.js` | JSON 저장과 열기 |
| `main/updater.js` | 자동 업데이트 |
| `main/analytics.js`, `main/crash-report.js` | 사용 기록, 오류 기록 |
| `preload.js` | 화면에 `window.electronAPI`로 여는 함수 전부 |

### 화면 (`public/js/`)

| 파일 | 하는 일 |
|---|---|
| `app.js` | 시작점 |
| `state.js` | 캡처, 고른 요청, 탭 |
| `dom.js` | `data-action` 클릭 처리, 이스케이프 |
| `i18n.js`, `locales.js` | 한국어·영어 |
| `proxy.js` | 왼쪽 제어판 |
| `capture-list.js` | 요청 목록 |
| `detail.js` | 탭과 상세 화면 |
| `json-tree.js`, `search.js`, `chips.js`, `cost.js`, `anatomy.js` | 상세 화면의 부품 |
| `size-view.js`, `flow-view.js`, `compare-view.js` | Size, Tool Flow, Compare 탭 |
| `capture-files.js` | Open, Save, Share |
| `ai-state.js`, `ai-flow.js`, `ai-advice.js`, `ai-chat.js` | AI Analysis 탭 |
| `flowchart.js`, `markdown.js`, `tips.js` | AI 답 그리기 |
| `mechanisms.js`, `prompts.js`, `pricing.js`, `parts.js`, `compare.js`, `tool-flow.js`, `redact.js`, `capture-file.js` | 화면과 상관없는 계산. 단위 테스트가 그대로 불러 쓴다 |

## 규칙

- 버튼은 `data-action="이름"`을 달고, 그 모듈의 `onAction({ 이름() {} })`에 할 일을 적는다. `onclick`과 줄 안 `<script>`는 CSP가 막는다.
- HTML에 넣는 바깥 글은 반드시 `esc()`를 거친다.
- 화면 글자는 `locales.js`의 두 언어에 함께 넣는다.
- 실패는 메인이 `code`로 알리고, 문장은 화면이 만든다.
- IPC를 더할 때는 `main/`의 `register`와 `preload.js`를 같이 고친다. 듣는 쪽은 `on*`이 돌려주는 함수로 끊는다.
- 연 파일은 남이 만든 것일 수 있다. 캡처의 새 칸을 화면에서 쓰면 `capture-file.js`의 모양 확인도 고친다.
- 새 모델이 나오면 `pricing.js`의 표와 날짜를 고친다.

## 실행과 검사

```bash
npm start            # 실행
npm run test:unit    # 계산 모듈
npm run test:e2e     # 진짜 앱을 띄워 눌러 보기
npm run dist:mac     # 배포 파일 만들기 → release/
```

- E2E는 가짜 API 서버와 가짜 `claude`(`tests/e2e/support/`)를 쓴다. 진짜 호출은 없다.
- `walkthrough.spec.ts`는 모든 버튼을 두 언어로 눌러 본다. `fixes.spec.ts`는 예전에 틀렸던 동작을 지킨다. `learning.spec.ts`는 Size, Tool Flow, Compare와 파일 열기를 본다.
- 두 버전을 비교하려면 `APP_ROOT=<다른 폴더>`로 같은 검사를 돌리고, `SNAP_DIR=<폴더>`로 화면을 남긴다.
