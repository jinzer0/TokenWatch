# TokenWatch 데스크톱 디자인

TokenWatch는 로컬 AI 코딩 사용량을 빠르게 확인하는 작업 공간이다. 화면을 열면 조회 범위, 그 범위의 핵심 숫자, 숫자를 설명하는 추이와 도구 순위를 차례로 읽을 수 있다. 모든 분석은 typed preload가 전달한 정제된 집계로 렌더링한다.

## 시각 문법

Graphite는 차가운 먹색의 배경 위에 한 단계 밝은 패널을 배치한다. Paper, Slate, Amber Night에도 같은 명도 단계와 정보 순서를 적용한다. 선택과 상호작용에는 `--accent`, 환산 비용에는 `--cost`, 확인이 필요한 상태에는 `--shortage` 또는 `--danger`를 사용한다. 상태는 색과 함께 문구나 표시 형태로 전달한다. 배경, 사이드바, 패널, 조작 요소는 각각 `--surface`, `--inset`, `--panel`, `--raised`를 사용한다.

시스템 글꼴과 한글 대체 글꼴을 사용한다. 화면 제목은 28px, 패널 제목은 15–16px, 본문과 표는 13–14px, 단위와 보조 맥락은 12–13px를 기준으로 한다. 수량에는 등폭 숫자를 적용하고, 비교 표의 수량 열은 오른쪽에 맞춘다. 화면 설정의 토큰 상세·축약 선택을 모든 토큰 수에 적용하고, 축약 값에서는 정확한 수를 확인할 수 있다. [Apple 타이포그래피](https://developer.apple.com/design/human-interface-guidelines/typography) · [W3C 한글 줄바꿈](https://www.w3.org/TR/klreq/#line-breaking-rules) · [GOV.UK 표 지침](https://design-system.service.gov.uk/components/table/)

## 화면별 정보 순서

| 화면        | 첫 화면에서 읽는 내용                                         | 이어지는 작업                                              |
| ----------- | ------------------------------------------------------------- | ---------------------------------------------------------- |
| 사용량 개요 | UTC 기간, 총 토큰, API 환산 비용, 이벤트                      | 일별 추이와 도구 순위를 비교하고 도구나 날짜 상세 열기     |
| 도구·모델   | 집계 기준, 그룹 검색, 총 토큰 중심의 비교 표                  | 선택 그룹의 입력·출력·캐시·추론 및 비용 읽기               |
| 일별 기록   | UTC 날짜, 토큰 수와 같은 기간 기준의 규모 막대, 이벤트와 비용 | 날짜를 선택해 토큰 구성을 확인하고 보고서 옵션 열기        |
| 구독 한도   | 공급자 상태와 선택 항목, 관측된 잔여 한도와 리셋              | 조회 시점을 확인하고 지원되는 Codex 한도 갱신              |
| 데이터 진단 | 수집·비용·세션·인사이트 종류와 현재 상태                      | 예산 비교, 안전한 권장 조치, 가격·수집·세션 세부 항목 확인 |
| 보고서 저장 | 보고서 종류, 파일 형식, 실제 집계 범위                        | 앱에 연결된 저장 창을 사용하고 저장한 파일 열기            |
| 화면 설정   | 테마 미리보기, 상세·축약 숫자 예시                            | 선택을 적용하고 키보드로 원위치 복귀                       |

개요는 날짜가 적용되는 핵심 지표와 일별 차트 옆에 도구 순위를 둔다. 막대의 분모는 선택한 기간의 전체 토큰이며 순위에 표시된 도구 수와 무관하다. 차트에서는 포인터와 방향키로 실제 관측한 날짜를 살펴보고, 수치 목록과 축약 값의 툴팁에서 정확한 값을 확인한다. 저장된 기록이 없는 날짜는 선의 공백으로 나타내고, 관측한 0과 비용 미확인은 수치 설명에서 각각 표시한다. [Plausible 대시보드](https://plausible.io/docs/guided-tour) · [Grafana 대시보드](https://grafana.com/docs/grafana/latest/visualizations/dashboards/build-dashboards/best-practices/) · [Apple 차트 지침](https://developer.apple.com/design/human-interface-guidelines/charting-data)

도구·모델은 집계 기준과 그룹 검색을 표에 연결한다. 숫자 크기, 상대 막대, 선택 행과 상세 패널은 한 화면에 있는 항목을 비교하도록 돕는다. 폭이 줄면 상세 패널을 표 아래에 배치한다. 표에는 행과 열 제목을 유지하고, 정렬 중인 열을 `aria-sort`로 표시한다. [Carbon 표 지침](https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines) · [WAI 정렬 표](https://www.w3.org/WAI/ARIA/apg/patterns/table/examples/sortable-table/)

컴퓨터의 현지 시간 기준 오늘·이번 주와 월 예산은 별도 영역에 둔다. 알려진 API 환산 비용, 부분 확인 금액, 가격 미확인, 확인된 0달러를 구분한다. 월 예산에는 실제 기준과 확인된 비용을 함께 표시한다. 구독 한도는 공급자 관측 데이터와 보존된 조회 시각을 사용한다. [OpenAI 사용량과 비용](https://help.openai.com/en/articles/10478918-reviewing-api-usage-and-costs) · [Vercel 비용 범위](https://vercel.com/docs/pricing/manage-and-optimize-usage#read-the-summary-and-breakdown) · [AWS 예산](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-view.html) · [Codex 리셋](https://help.openai.com/en/articles/20001498-how-resets-work-in-codex)

## 탐색과 상태

- 사이드바의 목적지와 현재 선택을 계속 찾을 수 있게 한다. 이동하면 본문 첫 위치와 제목으로 포커스를 옮긴다. 화면 설정은 버튼과 macOS의 ⌘, 단축키로 연다. [Apple 사이드바](https://developer.apple.com/design/human-interface-guidelines/sidebars) · [Apple 키보드](https://developer.apple.com/design/human-interface-guidelines/keyboards)
- 초기 수집 안내, 빈 기간, 데이터베이스 문제는 서로 다른 상태와 행동으로 안내한다. 조회 실패 시 마지막 성공 화면과 재시도 행동을 함께 표시한다. [PatternFly 빈 상태 지침](https://www.patternfly.org/components/empty-state/design-guidelines/) · [Carbon 알림](https://www.carbondesignsystem.com/building-blocks/core/components/notification/guidelines)
- 1180×760과 900×600을 기준으로 차트, 비교 표, 피드백의 배치를 확인한다. 포커스는 선택 상태와 구분하고 작은 창에서도 주 작업을 키보드로 이용할 수 있게 한다. 비용과 예산은 좁은 영역에서 비교 값이 줄바꿈되도록 배치한다. 가격 출처, 수집 기록, 세션 식별값은 펼쳐서 읽을 수 있다.

## 프라이버시

프롬프트, 응답, 자격증명, 원본 경로와 세션 ID, 원시 레코드, SQL, 스택 추적, 임의 메타데이터를 화면이나 로그에 표시하지 않는다. 내보내기 결과는 정제된 파일 이름과 결과를 표시한다. 시각 검증에는 별도 DB와 합성 기록을 사용한다.
