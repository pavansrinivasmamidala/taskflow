import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface ChartRow {
  label: string;
  values: number[];
}

let nextId = 0;

/**
 * Horizontal (optionally stacked) bar chart drawn with CSS. Values are printed on the bars and
 * the chart has a text summary; a data table with the same numbers is one click away, so the
 * information never depends on seeing the bars or telling colours apart.
 */
@Component({
  selector: 'tf-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <figure [attr.aria-labelledby]="id + '-title'">
      <figcaption>
        <h2 [id]="id + '-title'">{{ heading() }}</h2>
        @if (series().length > 1) {
          <ul class="legend" aria-hidden="true">
            @for (s of series(); track s; let i = $index) {
              <li><span class="swatch" [attr.data-series]="i"></span>{{ s }}</li>
            }
          </ul>
        }
      </figcaption>
      <div class="chart" role="img" [attr.aria-label]="summary()">
        @for (row of rows(); track row.label) {
          <div class="row">
            <span class="label">{{ row.label }}</span>
            <span class="track">
              @for (v of row.values; track $index) {
                @if (v > 0) {
                  <span class="bar" [attr.data-series]="$index" [style.inline-size.%]="(v / max()) * 100">{{ v }}</span>
                }
              }
              @if (total(row) === 0) {
                <span class="zero">0</span>
              }
            </span>
          </div>
        }
      </div>
      <details>
        <summary>Show as table</summary>
        <table>
          <caption class="cdk-visually-hidden">
            {{
              heading()
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">{{ labelHeader() }}</th>
              @for (s of series(); track s) {
                <th scope="col">{{ s }}</th>
              }
              @if (series().length > 1) {
                <th scope="col">Total</th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of rows(); track row.label) {
              <tr>
                <th scope="row">{{ row.label }}</th>
                @for (v of row.values; track $index) {
                  <td>{{ v }}</td>
                }
                @if (series().length > 1) {
                  <td>{{ total(row) }}</td>
                }
              </tr>
            }
          </tbody>
        </table>
      </details>
    </figure>
  `,
  styleUrl: './bar-chart.component.scss',
})
export class BarChartComponent {
  readonly heading = input.required<string>();
  readonly labelHeader = input('Item');
  readonly series = input.required<string[]>();
  readonly rows = input.required<ChartRow[]>();
  readonly id = `chart-${nextId++}`;

  readonly max = computed(() => Math.max(1, ...this.rows().map((r) => this.total(r))));
  readonly summary = computed(() => {
    const parts = this.rows().map((r) =>
      this.series().length > 1
        ? `${r.label}: ${r.values.map((v, i) => `${v} ${this.series()[i]?.toLowerCase()}`).join(', ')}`
        : `${r.label}: ${r.values[0] ?? 0}`,
    );
    return `${this.heading()}. ${parts.join('; ')}.`;
  });

  total(row: ChartRow): number {
    return row.values.reduce((a, b) => a + b, 0);
  }
}
