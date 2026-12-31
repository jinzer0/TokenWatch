# TokenWatch

AI 코딩 에이전트의 토큰 사용량과 예상 비용을 로컬에서 확인하는 CLI, TUI, macOS 데스크톱 앱입니다.

[Releases에서 최신 버전 받기](https://github.com/jinzer0/TokenWatch/releases)

TokenWatch는 사용량 메타데이터를 로컬 SQLite에 저장합니다. 프롬프트, 응답, 자격 증명, 원본 경로, 원본 session ID는 저장하거나 화면에 보여주지 않습니다.

## 주요 기능

- AI 코딩 에이전트의 토큰 사용량과 예상 비용을 로컬에서 기록합니다.
- CLI, Ink TUI, Electron 데스크톱 화면에서 같은 로컬 데이터를 봅니다.
- 모델, 에이전트, 소스, 날짜, 월, 세션 단위로 사용량을 묶어 봅니다.
- `summary`, `watch`, `budget status`, `heatmap`, `insights`, `graph`, `wrapped` 같은 보고 명령을 제공합니다.
- JSON 가져오기와 내보내기를 지원합니다.
- TUI에서 Overview, Budget Status, Activity Heatmap, Usage, Minutely Usage, Stats, Agents view를 제공합니다.
- 비용은 계획을 돕기 위한 추정치입니다. 가격을 모르는 이벤트는 `unknown` 또는 `null`로 남기며 `$0.00`으로 바꾸지 않습니다.

소스 checkout의 데스크톱 preview는 Graphite·Paper·Slate 테마를 저장하고, 오늘/이번 주 로컬 통계·이전 같은 경과 구간 비교·7일 추이와 구독 한도를 분리해서 보여줍니다. 기존 분석·필터·진단·내보내기도 유지합니다. 이 preview 변경을 기존 배포 DMG에 포함된 기능으로 단정하지 않습니다.

구독 한도는 설치·인증된 공식 Codex 클라이언트에서 명시적으로 갱신합니다. 앱 초기 실행은 캐시만 읽고, 구독 갱신을 누른 뒤 보이는 창에서 60초마다 조회합니다. 숨김 중 조회는 중지합니다. Claude는 공식 statusline 입력을 별도로 전달해야 하며 자동 설치·로그인·기존 설정 변경은 하지 않습니다. Codex를 조회할 수 없으면 CLI 설치 확인, ChatGPT 로그인 필요, 조회 실패 등 단계에 맞는 안내를 표시합니다. Cursor 개인 구독 한도 연동은 미지원입니다.

Codex 실행 파일은 현재 PATH에서 먼저 찾고, macOS에서는 표준 Homebrew prefix도 확인합니다. 사용자 홈의 `.local/bin`·`.npm-global/bin`도 확인하므로 Finder/Dock의 축소된 PATH에만 의존하지 않습니다. 표준 NVM 설치 위치도 확인해 터미널에서만 인식되는 Codex를 찾습니다. 다른 설치 prefix는 `TOKENWATCH_CODEX_EXECUTABLE`에 실행 가능한 Codex 파일의 절대 경로를 지정합니다. 이 값이 유효하지 않으면 다른 client로 대체하지 않습니다. 선택한 prefix는 해당 child PATH에만 추가하며 로그인 shell이나 패키지 manager를 실행하지 않습니다. 경로는 메모리 내 실행에만 사용하고 저장소·화면·로그에 반환하지 않습니다.

Windows에서는 각 PATH prefix의 `codex.exe`와 npm의 `codex.cmd`를 확인합니다. `.cmd`는 batch/shell로 실행하지 않고 같은 prefix의 `node_modules/@openai/codex/bin/codex.js`를 검증된 `node.exe`로 직접 실행합니다. 명시적인 `.cmd` override에도 같은 규칙을 적용하며 공식 script 또는 Node가 없으면 조회 환경 확인 필요로 처리합니다. 임의 batch 내용이나 다른 target을 해석/실행하지 않습니다.

npm launcher의 `env node` 실행을 위해 Codex prefix·기존 PATH/표준 prefix·현재 Node prefix·절대 경로의 `NVM_BIN`에서도 실행 가능한 Node를 확인합니다. 없으면 표준 `~/.nvm/versions/node`의 설치 version을 숫자 기준 내림차순으로 확인하고 검증된 Node prefix를 child PATH에만 추가합니다. Electron 자체를 Node로 간주하거나 로그인 shell/nvm 명령을 실행하지 않습니다. 사용자 지정 nvm 루트는 GUI 환경에 절대 경로의 `NVM_BIN`을 전달해야 합니다. Node가 없더라도 standalone native Codex 실행을 막지는 않습니다.

GUI 앱에 임의 prefix를 지정할 때는 로컬 터미널에서 `launchctl setenv TOKENWATCH_CODEX_EXECUTABLE "<absolute-path-to-codex>"`를 실행하고 앱을 완전히 종료한 뒤 다시 엽니다. 지정 해제는 `launchctl unsetenv TOKENWATCH_CODEX_EXECUTABLE`입니다. CLI에서는 해당 환경 변수를 명령에 전달하면 됩니다. 이 설정은 설치된 공식 client를 선택하는 것이며 인증이나 로그인은 변경하지 않습니다.

로컬 토큰/예상 비용을 구독 한도로 대체하지 않습니다. 계정 연속성·원본 시각·절대 한도/단위·완전 소비 이력이 확인되지 않아 실제 여유율·소진 전망은 제공하지 않습니다. 과거 조회 기록이 학습 가능한 소비 이력이라는 뜻도 아닙니다.

## 설치

### macOS (DMG)

1. [Releases](https://github.com/jinzer0/TokenWatch/releases)에서 최신 DMG(`TokenWatch-<version>-<arch>.dmg`)를 다운로드합니다.
2. DMG를 엽니다.
3. `TokenWatch`를 `Applications`로 옮깁니다.

### Linux (`.deb` 권장, AppImage 지원)

- **Ubuntu 24.04+ / Debian 계열 (권장: `.deb`)**:
  - `TokenWatch-<version>-amd64.deb` 또는 `TokenWatch-<version>-arm64.deb`를 다운로드해 설치합니다.
  - `.deb` 패키지는 설치 시 TokenWatch 전용 AppArmor 프로필(`/etc/apparmor.d/tokenwatch`)을 함께 등록하므로, Ubuntu 24.04+ 기본 보안 정책(`kernel.apparmor_restrict_unprivileged_userns=1`)을 유지한 채 Chromium 샌드박스가 활성화된 상태로 바로 실행됩니다.

  ```bash
  sudo apt-get install ./TokenWatch-<version>-amd64.deb
  ```

- **AppImage (`TokenWatch-<version>-x86_64.AppImage`, `TokenWatch-<version>-arm64.AppImage`)**:
  - TokenWatch AppImage는 보안을 위해 `--no-sandbox`를 자동으로 추가하지 않으며, 샌드박스를 사용할 수 없는 환경에서는 fail-closed로 종료합니다.
  - **Ubuntu 24.04+ 기본 보안 정책 환경**에서 AppImage를 직접 실행하려면 `--no-sandbox` 우회 대신 AppImage를 고정 경로에 두고 해당 실행 파일에 한정한 AppArmor `userns` 프로필을 등록하거나, 위의 `.deb` 패키지를 사용하세요.
  - Ubuntu 24.04 기본 환경에는 FUSE2가 미설치되어 있으므로, AppImage를 직접 실행하려면 `libfuse2t64`를 설치하거나 `APPIMAGE_EXTRACT_AND_RUN=1 ./TokenWatch-<version>-<arch>.AppImage`로 실행해야 합니다.

## 빠른 시작

CLI를 빌드했거나 `tokenwatch` 명령이 PATH에 잡혀 있다면 아래처럼 시작할 수 있습니다.

```bash
tokenwatch --help
tokenwatch scan --source codex --path <usage-file>
tokenwatch summary
tokenwatch tui
```

자주 쓰는 흐름은 간단합니다.

1. `scan`으로 로컬 사용량 파일을 읽습니다.
2. `summary`로 전체 사용량을 확인합니다.
3. `tui`로 터미널 대시보드를 엽니다.
4. 필요하면 `budget status`, `watch`, `heatmap`으로 예산과 활동 추이를 봅니다.

### 구독 메타데이터 조회

```bash
tokenwatch subscription --provider codex
tokenwatch subscription --provider codex --record
tokenwatch subscription --provider claude --stdin --record < statusline-input.json
```

기본 조회는 DB를 열거나 데이터를 저장하지 않습니다. `--record`만 전체 usage DB 경로에 `.subscription-metadata.db`를 붙인 별도 파일에 정규화된 관측을 저장합니다. 데스크톱의 구독 갱신도 이 별도 저장소를 사용하며 usage DB는 읽기 전용입니다. `TOKENWATCH_DB_PATH`가 같은 디렉터리의 서로 다른 파일을 가리켜도 관측은 서로 격리됩니다. `TOKENWATCH_DB_PATH=:memory:`이면 구독 관측도 메모리에만 저장되며 종료 후 사라집니다. 이전의 공유 `subscription-metadata.db`는 자동으로 읽거나 이전하지 않습니다.

Claude 입력에서는 `rate_limits.five_hour`/`seven_day`의 사용 비율·리셋만 취하고 다른 필드는 저장하지 않습니다. stdin은 256 KiB·10초로 제한됩니다. statusline emitter 연결과 실제 Claude/Cursor 구독 검증이 완료된 것은 아닙니다. TokenWatch는 인증 파일·키·토큰이나 계정 식별자를 직접 읽어 연동하지 않습니다.

Codex가 `ordinaryUsageAllowed: false`를 반환하면 `usage-blocked`(포함 사용 차단)로 표시하고 잔여 숫자를 표시하지 않습니다. 명시적 null은 `usage-unverified`(사용 권한 미확인)이며 이전 잔여량·리셋 시간도 숨깁니다. 차단 또는 권한 미확인 이전 관측은 후속 조회 실패나 앱 재실행으로 다시 표시되지 않습니다. 이 필드가 없는 응답의 한도 숫자는 관측값일 뿐 사용 허용이나 리셋 후 복구의 증거가 아닙니다. 갱신의 60초 제한은 시스템 시각 보정과 독립적인 monotonic 경과 시간으로 계산합니다.

## 소스에서 실행

필요한 도구는 다음과 같습니다.

- 소스 개발·데스크톱 패키징: Node.js 24.22.1
- Corepack pnpm, 이 저장소는 `pnpm@10.23.0`을 사용합니다.
- `better-sqlite3` native dependency를 빌드할 수 있는 환경

Electron 42 설치 도구는 Node.js 22.12 이상을 요구하므로 소스 개발·데스크톱 패키징은 릴리스 workflow와 같은 Node.js 24.22.1을 사용합니다. SQLite 보안 업데이트를 반영한 빌드된 CLI는 N-API 10을 지원하는 Node.js 22.14 이상이 필요합니다(Node.js 23 계열은 23.6 이상). Node.js 20 지원은 종료했습니다. Node/Electron runtime을 바꾼 뒤에는 해당 runtime용 native rebuild와 로딩 확인이 필요합니다. `dev:desktop`은 새 설치에서도 Electron 바이너리를 먼저 준비한 뒤 개발 서버를 시작합니다.

```bash
corepack pnpm install
corepack pnpm build
```

개발 중에는 소스에서 CLI를 바로 실행할 수 있습니다.

```bash
corepack pnpm dev -- --help
corepack pnpm dev -- summary
corepack pnpm dev -- tui
```

데스크톱 앱을 개발하거나 패키징할 때는 `package.json`의 script를 사용합니다.

```bash
corepack pnpm dev:desktop
corepack pnpm build:desktop
corepack pnpm package:mac
```

`corepack pnpm package:mac`의 출력 파일 이름은 `TokenWatch-<version>-<arch>.dmg` 형식입니다.

## 개인정보 보호

TokenWatch는 사용자의 코딩 내용을 보관하는 도구가 아닙니다. 저장하고 보여주는 것은 토큰 수, 모델명, 에이전트명, 소스명, 시간, 예상 비용처럼 사용량을 이해하는 데 필요한 값입니다.

저장하거나 표시하지 않는 항목은 다음과 같습니다.

- 프롬프트와 응답 본문
- API 키, OAuth 토큰, 인증 정보, 자격 증명
- 원본 파일 경로
- 원본 session ID
- 원본 레코드와 임의 메타데이터 덤프

Export, TUI, 데스크톱 화면, JSON 출력도 같은 원칙을 따릅니다.
