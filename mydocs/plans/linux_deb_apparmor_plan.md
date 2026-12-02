# Linux Ubuntu 24.04+ 호환성 안내 및 `.deb` + AppArmor 패키징 계획

- 기준 계획: `mydocs/plans/linux_deb_apparmor_plan.md`
- 요청/범위: PR #32(`publish/release-verification-repair`) 후속으로 (1) `README.md`에 Ubuntu 24.04+ Linux 설치·AppImage 호환성 안내 추가, (2) `electron-builder.yml`·`package.json`·CI/release workflow에 `.deb`(x64/arm64) + 전용 AppArmor 프로필 패키징 및 Ubuntu 24.04 기본 보안 정책 그대로의 sandboxed smoke test 검증 추가.
- GitHub Issue / 마일스톤: 해당 없음 (PR #32 기존 context 연계)
- 상태: verified

## 목적

1. 일반 Linux(특히 Ubuntu 24.04+) 사용자가 `--no-sandbox` 우회 없이 TokenWatch 데스크톱 앱을 안전하게 설치·실행할 수 있도록 `.deb` (x64/arm64) 배포 타겟과 전용 AppArmor `userns` 프로필을 제공한다.
2. `README.md`에 Linux `.deb` 권장 설치 및 Ubuntu 24.04+ AppImage 호환성 제약(AppArmor `userns` 프로필, `libfuse2t64` / `APPIMAGE_EXTRACT_AND_RUN=1`, `--no-sandbox` 비권장)을 명확히 문서화한다.
3. GitHub Actions x64(`ubuntu-24.04`) 및 ARM64(`ubuntu-24.04-arm`)에서 `kernel.apparmor_restrict_unprivileged_userns=1` 기본 정책을 유지한 채 `.deb` 설치 → AppArmor 프로필 로드 확인 → sandbox 활성 실행 검증을 통과하고, 기존 AppImage strict verifier도 계속 통과함을 증명한다.

## 배경

- PR #32에서 `patches/app-builder-lib@26.18.0.patch`로 AppImage `AppRun`의 자동 `--no-sandbox` 주입을 제거해 Chromium sandbox fail-closed 계약을 확보했고, 일회성 CI runner의 AppArmor userns 사전 보정으로 AppImage x64/ARM64 smoke test를 복구했다.
- 그러나 AppImage는 단일 비특권 실행 파일이므로 Ubuntu 24.04+ 기본 보안 정책(`kernel.apparmor_restrict_unprivileged_userns=1`) 환경에서 시스템 AppArmor 프로필이나 SUID 권한을 자동 설치할 수 없다.
- `electron-builder@26.18.0`의 `FpmTarget`은 `.deb` 타겟에서 `/opt/TokenWatch/resources/apparmor-profile` 번들링과 `after-install`/`after-remove` 시 `/etc/apparmor.d/tokenwatch` 자동 등록·언로드를 기본 지원한다(`homepage` 및 `maintainer` 메타데이터 필요).

## 범위

### 포함

- Stage 1: `README.md` 설치 및 Linux(Ubuntu 24.04+) 호환성 안내 갱신
- Stage 2:
  - `electron-builder.yml`에 `linux.target`으로 `deb` 추가, `linux.maintainer` 지정 (`--no-sandbox` 추가 금지)
  - `package.json`에 `homepage`, `verify:linux-deb`, `package:linux:deb:x64`, `package:linux:deb:arm64` 스크립트 추가
  - `src/desktop/packaging/verifyLinuxDeb.ts` strict `.deb` verifier 구현(아카이브 헤더·SHA-256·AppArmor 프로필 포함 및 설치 확인·격리 DB·sandbox 활성 실행·민감정보 비노출 고정 진단 코드)
  - `tests/desktop/verifyLinuxDeb.test.ts` 및 `tests/desktop/packagingConfig.test.ts` 회귀 테스트 추가
  - `.github/workflows/linux-build-smoke.yml` 및 `.github/workflows/release-candidate.yml`에 Ubuntu 24.04 기본 AppArmor 정책 유지 상태의 `.deb` 빌드·체크섬·설치·strict smoke test·제거 검증 추가

### 제외

- `--no-sandbox` 추가 또는 Electron sandbox 비활성화
- 기존 AppImage strict verifier 조건 완화
- 기존 릴리즈 태그 변경, 자동 병합, GitHub Release 자동 발행

## 설계 방향

- 기존 `verifyLinuxAppImage.ts`와 동일한 의존성 주입·고정 진단 코드 패턴(`TW_LINUX_DEB_OK` / `TW_LINUX_DEB_FAILED_*`)으로 `verifyLinuxDeb.ts`를 작성해 테스트 가능성과 민감정보 비노출 원칙을 일관되게 유지한다.
- `.deb` 패키지는 `electron-builder@26.18.0`의 내장 `apparmor-profile.tpl` / `after-install.tpl` / `after-remove.tpl`을 사용하되, CI에서 실제 패키지에 `/opt/TokenWatch/resources/apparmor-profile`이 포함되었는지, 설치 후 `/etc/apparmor.d/tokenwatch`가 로드되어 `kernel.apparmor_restrict_unprivileged_userns=1` 그대로 Electron sandbox가 기동하는지 검증한다.
- CI 실행 순서: **먼저** `kernel.apparmor_restrict_unprivileged_userns=1` 기본 상태에서 `.deb` 설치 및 strict smoke test를 검증하고, 제거 확인 후 **그 다음에** 일회성 CI runner의 userns를 허용해 AppImage strict smoke test를 검증한다.

## 문서 위치 판단

| 파일                                      | 분류        | 독자               | 선택 위치       | 대안              | 이유                                                                                          |
| ----------------------------------------- | ----------- | ------------------ | --------------- | ----------------- | --------------------------------------------------------------------------------------------- |
| `README.md`                               | 사용자 문서 | 최종 사용자·기여자 | `README.md`     | `docs/` 신규 문서 | 기존 설치 섹션이 `README.md`에 있으며, 새 공식 문서 root 결정 없이 기존 위치를 최소 수정한다. |
| `mydocs/plans/linux_deb_apparmor_plan.md` | 작업 계획   | 작업자·리뷰어      | `mydocs/plans/` | 없음              | Issue 없는 작업의 단일 canonical 계획 위치.                                                   |

## 예상 변경 파일

- 신규: `mydocs/plans/linux_deb_apparmor_plan.md`
- 수정: `README.md`
- 수정: `electron-builder.yml`
- 수정: `package.json`
- 신규: `src/desktop/packaging/verifyLinuxDeb.ts`
- 신규: `tests/desktop/verifyLinuxDeb.test.ts`
- 수정: `tests/desktop/packagingConfig.test.ts`
- 수정: `.github/workflows/linux-build-smoke.yml`
- 수정: `.github/workflows/release-candidate.yml`

## 실행 구성과 비례 단계

| 단계    | 산출물                                                                                   | 검증                                                                                                        | 의존성 / 증거 |
| ------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------- |
| Stage 1 | `README.md` Linux `.deb` 권장 및 Ubuntu 24.04+ AppImage 호환성 안내                      | `corepack pnpm exec prettier --check README.md`, 내용 점검                                                  | 본 계획       |
| Stage 2 | `electron-builder.yml`, `package.json`, `verifyLinuxDeb.ts`, 테스트, CI/release workflow | `corepack pnpm test:desktop`, `typecheck`, `lint`, `prettier --check`, GitHub Actions x64/ARM64 실환경 검증 | Stage 1       |

## 작업과 수용 기준

| 작업                              | 수용 기준 ID | 관찰 가능한 완료 조건                                                                                                                                                                                                                                       | 검증 방법 / 근거                        |
| --------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Stage 1: README 문서화            | AC-1         | `README.md`에 macOS DMG, Linux `.deb`(Ubuntu 24.04+ 권장), AppImage 제약(`AppArmor userns` 프로필·`libfuse2t64`/`APPIMAGE_EXTRACT_AND_RUN=1`·`--no-sandbox` 비권장)이 민감정보·로컬 경로 없이 명시된다.                                                     | `README.md` 검토 + Prettier 검사        |
| Stage 2-A: `.deb` 패키징 설정     | AC-2         | `electron-builder.yml`과 `package.json`에 x64(`amd64`)/arm64 `.deb` 타겟, 메타데이터(`homepage`, `maintainer`), checksum/verify 스크립트가 추가되고 `--no-sandbox`가 없다.                                                                                  | `tests/desktop/packagingConfig.test.ts` |
| Stage 2-B: `.deb` strict verifier | AC-3         | `verifyLinuxDeb.ts`가 `.deb` 헤더·SHA-256·AppArmor 프로필 존재·격리 DB sandbox 실행·renderer marker·금지 패턴을 검증하고 고정 진단 코드만 출력한다.                                                                                                         | `tests/desktop/verifyLinuxDeb.test.ts`  |
| Stage 2-C: x64/ARM64 CI 실검증    | AC-4         | GitHub Actions `ubuntu-24.04`(x64) 및 `ubuntu-24.04-arm`(ARM64)에서 기본 `kernel.apparmor_restrict_unprivileged_userns=1` 유지 상태로 `.deb` 설치·AppArmor 프로필 로드·sandbox 실행(`TW_LINUX_DEB_OK`)이 통과하고, 이어 AppImage(`TW_LINUX_OK`)도 통과한다. | PR #32 GitHub Actions 실행 로그         |

## 검증 계획

- `TOKENWATCH_DB_PATH=/tmp/tokenwatch-desktop-smoke.db corepack pnpm test:desktop`
- `corepack pnpm typecheck`
- `corepack pnpm lint`
- 변경 파일 대상 `corepack pnpm exec prettier --check ...`
- `git diff --check`
- `publish/release-verification-repair` 푸시 후 GitHub Actions PR #32(Linux x64/ARM64 `.deb` + AppImage, macOS x64/ARM64) 전 항목 통과 확인

## 위험과 한정 결정

- 위험도/이유: **MEDIUM** — 기존 Electron 패키징·CI 검증 구조 안의 타겟 확장 및 문서 보강이며 breaking API, 데이터 마이그레이션, 자동 릴리즈/병합 없음.
- 권한: 사용자의 명시 요청("1, 2 계획부터 하고 워크플로대로 진행해") + `AGENTS.md` 상시 commit/push 위임 범위. Merge/Release/Tag 변경은 제외.

## 체크포인트와 공개

- **Stage 1 완료** (`45a7a22`): `README.md`에 macOS DMG, Linux `.deb`(Ubuntu 24.04+ 권장), AppImage 제약(`AppArmor userns`, `libfuse2t64` / `APPIMAGE_EXTRACT_AND_RUN=1`, `--no-sandbox` 비권장) 반영 및 Prettier 검증 통과.
- **Stage 2 완료** (`e12d0a6`, `e580641`, `dbb6569`):
  - `electron-builder.yml`에 `linux.target: [AppImage, deb]`, `linux.icon: build/icons`, `linux.maintainer` 추가 (`build/icons/512x512.png` 추가로 pnpm patch 경로의 `=` 문자로 인한 `fpm` 파싱 오류 해결).
  - `src/desktop/packaging/verifyLinuxDeb.ts` 및 `tests/desktop/verifyLinuxDeb.test.ts` 구현, 로컬 `test:desktop`(20개 파일 230개 테스트), `typecheck`, `lint`, `prettier` 전 항목 통과.
  - GitHub Actions Run `46832613077`(커밋 `dbb6569`)에서 x64(`ubuntu-24.04`) 및 ARM64(`ubuntu-24.04-arm`) 모두 기본 AppArmor 제한(`TW_CI_DEFAULT_APPARMOR_USERNS_RESTRICTED`) 유지 상태로 `.deb` 설치·AppArmor 프로필 로드·sandbox 실행(`TW_LINUX_DEB_OK`)·제거(`TW_DEB_CLEANUP_OK`) 통과, 이어 AppImage(`TW_LINUX_OK`) 및 macOS x64/ARM64 검증 모두 통과.
- Merge/Release/Tag 변경은 수행하지 않고 사용자 확인 대기 상태를 유지한다.
