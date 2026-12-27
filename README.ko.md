<div align="center">

# Claude Inspector

**Claude Code가 API에 실제로 무엇을 보내고 무엇을 받는지 그대로 보여주는 Mac 앱이에요.**

[설치](#설치) · [사용법](#프록시-모드) · [AI Analysis](#ai-analysis) · [배울 수 있는 것들](#배울-수-있는-것들) · [개인정보](#개인정보)

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![GitHub release](https://img.shields.io/github/v/release/kangraemin/claude-inspector)](https://github.com/kangraemin/claude-inspector/releases/latest)

[English](README.md) | **한국어**

</div>

터미널에서 쓰는 AI 코딩 도구 Claude Code에 한 줄만 입력해도, 실제로 나가는 요청에는 CLAUDE.md와 규칙, 메모리, 도구 정의, 지금까지의 대화가 함께 실려요. Claude Inspector는 Claude Code와 API 사이에서 요청을 하나씩 붙잡아, 어느 부분이 어디서 왔는지 이름표를 붙여 보여줘요.

<p align="center">
  <img src="public/screenshots/ko-2.png" width="100%" alt="캡처한 요청을 연 화면. 함께 들어간 CLAUDE.md, 규칙, 메모리, 스킬이 칩으로 표시되고, 비용이 캐시 읽기, 캐시 쓰기, 미캐시 입력, 출력으로 나뉘어 있어요" />
</p>
<p align="center"><sub>v1.1.4 화면이에요. 그 뒤로 탭 이름과 비용 계산식이 바뀌었어요.</sub></p>

## 설치

```bash
brew install --cask kangraemin/tap/claude-inspector
```

[Releases](https://github.com/kangraemin/claude-inspector/releases/latest)에서 Apple Silicon(arm64)용이나 Intel(x64)용 `.dmg`를 직접 받아도 돼요.

```bash
brew update && brew upgrade --cask claude-inspector   # 업그레이드
brew uninstall --cask claude-inspector                # 삭제
```

## 프록시 모드

프록시는 중간에서 통신을 대신 전달하는 프로그램이에요.

```mermaid
flowchart LR
    CC["Claude Code CLI"] -->|"http://localhost:9090"| P["Inspector 프록시<br/>(127.0.0.1)"]
    P -->|HTTPS| API["api.anthropic.com"]
    API -->|"응답을 조각 단위로 바로 전달"| P
    P --> CC
    P -.->|"요청과 응답 사본"| UI["앱 화면"]
```

1. 앱에서 **Start Proxy**를 눌러요.
2. Claude Code를 프록시를 거쳐 실행해요.

   ```bash
   ANTHROPIC_BASE_URL=http://localhost:9090 claude
   ```

3. 요청이 생길 때마다 목록에 나타나요. 눌러서 열어 보세요.

9090 포트를 이미 쓰고 있으면 앱이 빈 포트를 골라 실행 명령도 바꿔 줘요.

| 탭 | 보여주는 것 |
|---|---|
| **AI Analysis** | 고른 요청들이 어떤 흐름이었는지 단계별 설명 |
| **Request** | 요청 JSON 전체(접고 펼치기), 크기, 토큰, 예상 비용 |
| **Response** | 응답. 스트리밍으로 온 응답은 JSON 하나로 다시 조립 |
| **Anatomy** | 끼어든 내용을 하나씩 분리: CLAUDE.md, 규칙, 메모리, 슬래시 커맨드, 스킬, 서브에이전트, MCP 호출 |
| **Size** | 요청을 채운 것들: 시스템 글, 도구 설명, 끼워 넣은 글, 도구 결과. 줄을 누르면 큰 조각부터 보여요 |
| **Tool Flow** | 질문 → 도구 호출 → 결과 → 답을 차례로. 이번에 처음 실린 결과를 표시해요 |
| **Compare** | 이전 요청보다 늘고 빠지고 바뀐 것만. 처음에는 같은 대화의 바로 앞 요청과 비교해요 |

**Save**를 누르면 세션마다 JSON 파일 하나로 저장되고, **Open**으로 다시 열 수 있어요. Claude Code를 실행하지 않아도 캡처를 볼 수 있어요. **Share**는 컴퓨터 사용자 이름, 이메일, 흔한 모양의 키를 가린 사본을 저장해요. 화면은 한국어와 영어를 바꿀 수 있어요.

## AI Analysis

JSON 원문만 봐서는 왜 그런 요청이 나갔는지 알기 어려워요. 요청을 고르고(클릭으로 선택, Shift+클릭으로 범위 선택) 분석 버튼을 누르면, 앱이 내 컴퓨터의 `claude` CLI를 Sonnet 모델로 실행해 이런 결과를 보여줘요.

- 번호가 붙은 단계별 설명. **Request #N** 배지를 누르면 그 요청의 도구 호출 위치로 이동해요
- 세션 흐름을 그린 Mermaid 순서도
- 지침 파일에서 줄일 만한 부분 조언(기본으로 켜져 있고 끌 수 있어요)
- 이어서 물어볼 수 있는 채팅창

`claude` 명령이 설치되고 로그인돼 있어야 하고, 내 Claude 사용량을 써요.

## 코드에서 볼 만한 곳

**스트리밍을 막지 않고 엿보기.** Claude Code는 답이 조각조각 바로 오기를 기대해요. 프록시는 조각이 도착하는 대로 넘기면서 사본을 모으고, 스트림이 끝난 뒤에 서버 전송 이벤트(SSE)를 메시지 하나로 조립해요. [main/proxy.js](main/proxy.js)와 [main/sse.js](main/sse.js)에 있어요.

**글 한 덩어리를 이름표 붙은 조각으로.** CLAUDE.md, 규칙, 메모리는 `<system-reminder>` 블록 안의 글로 들어와요. 앱은 `Contents of <경로> (<설명>):` 머리말을 기준으로 나누고 전역, 로컬, 규칙, 메모리로 구분해요. 칩을 누르면 JSON에서 그 줄을 펼쳐 줘요. [public/js/mechanisms.js](public/js/mechanisms.js)와 [public/js/chips.js](public/js/chips.js)에 있어요.

**세션 ID 없이 세션 구분하기.** 메시지가 둘 이상인 요청에서 첫 사용자 메시지를 꺼내 Claude Code가 끼워 넣은 글을 지우고, 앞 200자로 해시(짧은 식별값)를 만들어요. 값이 같은 요청은 같은 색으로 묶여요. [main/session.js](main/session.js)에 있어요.

**세션 전체를 프롬프트 하나에 담기.** 요청마다 앞 내용이 반복돼요. 그래서 분석 전에 오래된 순서로 정렬하고, 이전 메인 요청에 없던 도구와 동작만 적어요. [public/js/prompts.js](public/js/prompts.js)의 `summarizeCaptures`에 있어요.

## 배울 수 있는 것들

요청을 몇 개 캡처한 뒤 이런 점을 찾아보세요.

- **짧은 말에 딸려 가는 양.** `hello`를 보내고 Anatomy에서 함께 붙은 지침 파일을 확인해요.
- **대화가 쌓이는 모습.** 뒤쪽 요청에서 Compare를 열면 모델의 도구 호출과 그 결과가 덧붙은 것이 보여요.
- **MCP 도구를 불러오는 시점.** `ToolSearch` 호출 뒤에 `mcp__…` 호출이 이어지는지 봐요.
- **슬래시 커맨드와 스킬의 차이.** 커맨드는 `<command-message>` 블록으로, 모델이 고른 스킬은 `Skill` 도구 호출과 결과로 나타나요.
- **CLAUDE.md를 고치면 달라지는 것.** 고치기 전과 후에 같은 질문을 하고 Compare에서 두 요청을 골라요.
- **MCP 서버가 차지하는 크기.** 켜고 한 번, 끄고 한 번 캡처해서 Size의 MCP 줄을 비교해요.
- **서브에이전트가 받는 내용.** `Agent`나 `Task` 호출을 찾고 뒤따르는 짧은 요청을 열어 봐요.

Claude Code는 자주 바뀌어요. 정해진 숫자보다 직접 캡처한 결과를 믿으세요.

## 개인정보

- 프록시는 `127.0.0.1`에서만 열리고 `api.anthropic.com`으로만 전달해요.
- 캡처는 최근 50개만 메모리에 있고, Save를 눌러야 파일로 남아요. 저장한 파일에는 프롬프트 전체가 들어 있어요.
- Share는 정해진 모양으로 개인정보를 찾아요. 대화 속 이름, 회사 이야기, 코드는 남으니 나눠 주기 전에 직접 읽어 보세요.
- **AI Analysis는 내 CLI를 거쳐 Claude로 데이터를 보내요.** 줄인 요청 요약과, 조언을 만들 때는 지침 파일 전문이 포함돼요.
- 앱 실행, 탭 열람, 캡처한 요청의 모델 이름 같은 사용 기록을 Google Analytics로 보내요. ID는 실행할 때마다 새로 만드는 임의 값이고 프롬프트와 응답 글은 보내지 않아요. 앱 안에 끄는 기능은 없어요. 소스에서 직접 빌드하거나 실행한 앱은 `GA4_MEASUREMENT_ID`와 `GA4_API_SECRET`을 넣지 않으면 아무것도 보내지 않아요.
- 팁 문구는 GitHub에서 불러와요. Mermaid는 분석이 흐름도를 처음 그릴 때 공개 CDN에서 불러와요.

## 알려진 한계

- 비용은 2026-12-25 API 정가로 계산한 추정치예요. 구독으로 쓸 때도 같은 정가로 보여 줘요. 가격표에 없는 모델은 "가격 모름"으로 나와요.
- AI 분석은 앱을 한 번 켠 동안 `claude`를 최대 100번까지만 불러요.
- 세션 구분과 서브에이전트 판별은 메시지 내용과 개수로 짐작한 결과예요. 메시지가 하나뿐인 요청은 따로 묶여요.
- 1.2.1까지는 릴리스에 업데이트 파일이 없었어요. 1.2.2부터는 앱이 스스로 업데이트할 수 있어요.
- 릴리스는 macOS용이에요. `dist:win` 빌드 스크립트는 있지만 최신 릴리스에 Windows 빌드는 없어요.

## 개발

```bash
git clone https://github.com/kangraemin/claude-inspector.git
cd claude-inspector
npm install
npm start            # 앱 실행
npm run test:unit    # 해석, 프롬프트, 가격 계산 테스트 (Node 테스트 러너)
npm run test:e2e     # 진짜 앱을 띄워 눌러 보는 Playwright 테스트
```

E2E 테스트는 가짜 API 서버와 가짜 `claude`를 써서 돌려도 비용이 들지 않아요.

| 경로 | 역할 |
|---|---|
| `main.js` | 앱을 켜고 끄기 |
| `main/` | 프록시, 스트림 조립, `claude -p` 호출, 내보내기, 업데이트, 사용 기록 |
| `preload.js` | `main/`과 화면을 잇는 다리 |
| `public/` | 화면. `index.html`, `style.css`, `js/`의 순수 JavaScript 모듈. 프레임워크와 번들러 없음 |
| `tests/` | 단위 테스트와 E2E 테스트 |

## 라이선스

[MIT](LICENSE)
