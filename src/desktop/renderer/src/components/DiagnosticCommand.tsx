import { useState, type ReactElement } from 'react';

import '../diagnosticPanels.css';

export const diagnosticCommands = {
  'run-scan': {
    template: 'tokenwatch scan --source <source> --path <path>',
    help: '터미널에서 <source>를 도구 이름으로, <path>를 수집할 경로로 바꿔 실행하세요.'
  },
  'review-failed-scan': {
    template: 'tokenwatch doctor --sources',
    help: '터미널에서 도구별 수집 결과와 오류 코드를 확인할 수 있습니다.'
  },
  'add-custom-price': {
    template:
      'tokenwatch pricing set --provider <provider> --model <model> --input <usd> --output <usd>',
    help: '터미널에서 공급자와 모델 이름, 토큰 100만 개당 입력·출력 가격(USD)을 각각 넣으세요.'
  },
  'review-budget-threshold': {
    template: 'tokenwatch budget list',
    help: '터미널에서 설정된 예산 한도와 적용 대상을 확인할 수 있습니다.'
  },
  'set-budget-threshold': {
    template: 'tokenwatch budget set --scope monthly_total --threshold <usd>',
    help: '터미널에서 <usd>를 월간 전체 예산 금액(USD)으로 바꿔 실행하세요.'
  },
  'inspect-sessions': {
    template: 'tokenwatch summary --group-by session --json',
    help: '터미널에서 세션별 사용량 집계를 JSON으로 확인할 수 있습니다.'
  },
  'label-projects': {
    template: 'tokenwatch config set project_label <label>',
    help: '터미널에서 <label>을 앞으로 수집할 기록에 붙일 이름으로 바꿔 실행하세요.'
  }
} as const;

const copyFeedback = {
  idle: '',
  copied: '복사했습니다.',
  failed: '자동 복사에 실패했습니다. 명령을 선택해 직접 복사하세요.'
} as const;

export const DiagnosticCommand = ({
  action,
  label
}: {
  readonly action: keyof typeof diagnosticCommands;
  readonly label: string;
}): ReactElement => {
  const [copyState, setCopyState] = useState<keyof typeof copyFeedback>('idle');
  const { template, help } = diagnosticCommands[action];

  const copyCommand = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(template);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  return (
    <div className="diagnostic-command">
      <p className="diagnostic-command-help">{help}</p>
      <div className="diagnostic-command-line">
        <code>{template}</code>
        <button
          aria-label={`${label} 명령 복사`}
          className="workspace-action"
          onClick={() => void copyCommand()}
          type="button"
        >
          명령 복사
        </button>
      </div>
      <p className="diagnostic-copy-status" role="status">
        {copyFeedback[copyState]}
      </p>
    </div>
  );
};
