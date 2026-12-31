// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { BudgetPricingDiagnosticsPanel } from '../../src/desktop/renderer/src/components/BudgetPricingDiagnosticsPanel.js';
import { assertDomTextPrivacy, forbiddenOutputFixtures } from '../privacyOutput.js';
import { pricingDiagnosticFixture } from './helpers/diagnosticFixtures.js';
import { populatedSnapshot } from './helpers/rendererFixtures.js';

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('desktop budget and pricing diagnostics', () => {
  it('offers a copyable monthly budget template when the budget is unset', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const { dashboard } = populatedSnapshot({ budgetDiagnostics: [] });
    if (!dashboard) throw new Error('Expected a populated test dashboard');

    render(<BudgetPricingDiagnosticsPanel dashboard={dashboard} />);
    const budget = within(screen.getByRole('region', { name: '월 예산' }));
    expect(budget.getByRole('heading', { name: '설정된 월 예산이 없습니다' })).toBeTruthy();
    expect(budget.getByText(/<usd>를 월간 전체 예산 금액\(USD\)으로 바꿔/)).toBeTruthy();

    fireEvent.click(budget.getByRole('button', { name: '월 예산 설정 명령 복사' }));
    expect(await budget.findByRole('status')).toBeTruthy();
    expect(await budget.findByText('복사했습니다.')).toBeTruthy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      'tokenwatch budget set --scope monthly_total --threshold <usd>'
    );

    writeText.mockRejectedValueOnce(new Error('unavailable'));
    fireEvent.click(budget.getByRole('button', { name: '월 예산 설정 명령 복사' }));
    expect(await budget.findByText(/명령을 선택해 직접 복사하세요/)).toBeTruthy();
    expect(
      budget.getByText('tokenwatch budget set --scope monthly_total --threshold <usd>')
    ).toBeTruthy();
  });

  it('keeps unknown, partial and known zero costs distinct and discloses the pricing metadata', () => {
    const unsafe = forbiddenOutputFixtures.map((fixture) => fixture.sample).join(' ');
    const { dashboard } = populatedSnapshot({
      pricingDiagnostics: [
        pricingDiagnosticFixture({
          model: 'safe-unpriced',
          provider: null,
          estimatedCostUsd: null,
          cacheStatus: 'negative-cache',
          diagnosticStatus: 'negative-cache',
          pricingSource: unsafe,
          pricingConfidence: null,
          matchedKey: null,
          unknownCostEventCount: 5,
          unknownCostTokenCount: 1234,
          recommendedAction: 'add custom price'
        }),
        pricingDiagnosticFixture({ model: 'safe-free', estimatedCostUsd: 0 }),
        pricingDiagnosticFixture({ model: 'safe-partial', unknownCostEventCount: 2 })
      ]
    });
    if (!dashboard) throw new Error('Expected a populated test dashboard');

    const { container } = render(<BudgetPricingDiagnosticsPanel dashboard={dashboard} />);
    const table = within(screen.getByRole('table', { name: '모델별 가격' }));
    expect(table.getAllByRole('columnheader')).toHaveLength(4);
    expect(table.getByRole('row', { name: /safe-unpriced/ }).textContent).toContain('가격 미확인');
    expect(table.getByRole('row', { name: /safe-free/ }).textContent).toContain('$0.00');
    expect(table.getByRole('row', { name: /safe-partial/ }).textContent).toContain(
      '$12.34가격 확인분'
    );
    expect(table.queryByRole('term', { name: '가격 출처' })).toBeNull();

    const details = table.getByRole('button', { name: 'safe-unpriced 가격 상세' });
    expect(details.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(details);
    expect(details.getAttribute('aria-expanded')).toBe('true');
    const detailsRow = table.getByRole('row', { name: /가격 연결 상태/ });
    const detail = within(detailsRow);
    expect(detail.getByText('일치 가격 없음이 저장됨', { selector: 'dd' })).toBeTruthy();
    expect(detail.getByText('1,234')).toBeTruthy();
    expect(detail.getByText('모델 단가를 직접 등록하세요.')).toBeTruthy();
    expect(detail.getByText('withheld label')).toBeTruthy();
    expect(detailsRow.id).toBe(details.getAttribute('aria-controls'));
    assertDomTextPrivacy(container.textContent ?? '');

    fireEvent.click(details);
    expect(table.queryByRole('row', { name: /가격 연결 상태/ })).toBeNull();
  });
});
