import { TestBed } from '@angular/core/testing';
import { BarChartComponent } from './bar-chart.component';

describe('BarChartComponent', () => {
  function render(series: string[], rows: Array<{ label: string; values: number[] }>) {
    const fixture = TestBed.createComponent(BarChartComponent);
    fixture.componentRef.setInput('heading', 'Tasks by assignee');
    fixture.componentRef.setInput('labelHeader', 'Assignee');
    fixture.componentRef.setInput('series', series);
    fixture.componentRef.setInput('rows', rows);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('gives the chart a text summary for screen readers', () => {
    const el = render(
      ['Open', 'Done'],
      [
        { label: 'Sam', values: [3, 1] },
        { label: 'Riley', values: [0, 2] },
      ],
    );
    expect(el.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe(
      'Tasks by assignee. Sam: 3 open, 1 done; Riley: 0 open, 2 done.',
    );
  });

  it('offers the same numbers as a data table with headers', () => {
    const el = render(['Open', 'Done'], [{ label: 'Sam', values: [3, 1] }]);
    const headers = [...el.querySelectorAll('thead th')].map((th) => th.textContent!.trim());
    expect(headers).toEqual(['Assignee', 'Open', 'Done', 'Total']);
    const row = [...el.querySelectorAll('tbody tr > *')].map((c) => c.textContent!.trim());
    expect(row).toEqual(['Sam', '3', '1', '4']);
    expect(el.querySelector('tbody th')!.getAttribute('scope')).toBe('row');
  });

  it('scales bars to the largest total and prints values on them', () => {
    const el = render(
      ['Tasks'],
      [
        { label: 'To do', values: [4] },
        { label: 'Done', values: [2] },
        { label: 'Review', values: [0] },
      ],
    );
    const bars = [...el.querySelectorAll<HTMLElement>('.bar')];
    expect(bars.map((b) => b.style.inlineSize)).toEqual(['100%', '50%']);
    expect(bars.map((b) => b.textContent)).toEqual(['4', '2']);
    expect(el.querySelector('.zero')!.textContent).toBe('0');
  });
});
