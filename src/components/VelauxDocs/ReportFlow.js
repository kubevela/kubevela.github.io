import React from 'react';
import { Arrow, Box, Head, useStepper } from './parts';
import styles from './styles.module.scss';

const LOCAL = { x: 10, y: 36, w: 200, h: 74 };
const GLOBAL = { x: 10, y: 186, w: 200, h: 74 };
const RUN = { x: 280, y: 96, w: 200, h: 104 };
const OUT = [
  { key: 'tiles', y: 20, title: 'Tiles', line: 'template.stats' },
  { key: 'chart', y: 112, title: 'Chart', line: '+chart markers' },
  { key: 'table', y: 204, title: 'Table', line: '+title row fields' },
];
const OUT_X = 550;
const OUT_W = 200;
const OUT_H = 66;

const STEPS = [
  {
    caption:
      'A report is CUE in a ConfigMap labelled velaux.oam.dev/report. In the project\'s namespace it is the project\'s own; in vela-system it is global, offered to every project. Where both have one of the same name, the project\'s wins.',
  },
  {
    caption:
      'You pick a project and a report, and VelaUX runs it over that project. Applications, runs and environments come from VelaUX; Kubernetes objects are listed in the project\'s namespaces as you, so a report sees only what you can.',
  },
  {
    caption:
      'The CUE works out template.rows and, if it has them, template.stats. The markers on the rows say which fields are columns, how they are formatted, and what links where.',
  },
  {
    caption:
      'The page draws the stats as tiles, the chart the +chart markers describe, and the table. Export CSV downloads the table as it stands.',
  },
];

// ReportFlow steps through a VelaUX report: where its CUE lives, what it reads
// and as whom, and how its result becomes tiles, a chart and a table.
export default function ReportFlow() {
  const { at, controls } = useStepper(STEPS.length, 2400);
  const kind = (step) => (at === step ? 'owner' : 'card');
  const show = (step) => (at >= step ? styles.shown : styles.hidden);
  const runIn = { x: RUN.x - 3, y: RUN.y + RUN.h / 2 };
  const runOut = { x: RUN.x + RUN.w + 2, y: RUN.y + RUN.h / 2 };
  return (
    <figure className={styles.figure}>
      <div className={styles.bar}>{controls}</div>
      <div className={styles.scroll}>
        <svg
          className={styles.dg}
          viewBox="0 0 760 330"
          role="img"
          aria-label="How a VelaUX report runs. Its CUE sits in a ConfigMap labelled velaux.oam.dev/report, either in the project's namespace, as the project's own, or in vela-system, as a global report; a project's report hides a global one of the same name. VelaUX runs it over the picked project, reading applications, runs and environments from VelaUX and listing Kubernetes objects in the project's namespaces as the signed-in user. The CUE works out rows and stats, and the page draws the stats as tiles, a chart from the chart markers, and a table from the row fields that carry a title. The table can be exported as CSV.">
          <Head id="vxr-head" />
          <Box {...LOCAL} kind={kind(0)} title="This project" lines={['ConfigMap in the', 'project namespace']} />
          <Box {...GLOBAL} kind={kind(0)} title="Global" lines={['ConfigMap in', 'vela-system']} />
          <g className={show(0)}>
            <rect className={styles.chip} x={LOCAL.x + 20} y={136} width={160} height={24} rx={12} />
            <text className={styles.chipText} x={LOCAL.x + LOCAL.w / 2} y={152} textAnchor="middle">
              same name: project wins
            </text>
          </g>

          <g className={show(1)}>
            {at >= 1 && (
              <>
                <Arrow head="vxr-head" d={`M ${LOCAL.x + LOCAL.w + 2} ${LOCAL.y + LOCAL.h / 2} C 250 ${LOCAL.y + LOCAL.h / 2}, 240 ${runIn.y}, ${runIn.x} ${runIn.y}`} />
                <Arrow head="vxr-head" soft d={`M ${GLOBAL.x + GLOBAL.w + 2} ${GLOBAL.y + GLOBAL.h / 2} C 250 ${GLOBAL.y + GLOBAL.h / 2}, 240 ${runIn.y}, ${runIn.x} ${runIn.y}`} />
              </>
            )}
            <Box {...RUN} kind={at === 1 || at === 2 ? 'owner' : 'card'} title="Run over the project" lines={at >= 2 ? ['works out rows', 'and stats'] : ['vela/report reads', 'the picked project']} />
            <rect className={styles.chip} x={RUN.x} y={226} width={RUN.w} height={24} rx={12} />
            <text className={styles.chipText} x={RUN.x + RUN.w / 2} y={242} textAnchor="middle">
              apps, runs: from VelaUX
            </text>
            <rect className={styles.chip} x={RUN.x} y={260} width={RUN.w} height={24} rx={12} />
            <text className={styles.chipText} x={RUN.x + RUN.w / 2} y={276} textAnchor="middle">
              #List: Kubernetes, as you
            </text>
          </g>

          {OUT.map((o) => (
            <g key={o.key} className={show(2)}>
              {at >= 2 && (
                <Arrow head="vxr-head" d={`M ${runOut.x} ${runOut.y} C ${runOut.x + 30} ${runOut.y}, ${OUT_X - 30} ${o.y + OUT_H / 2}, ${OUT_X - 3} ${o.y + OUT_H / 2}`} />
              )}
              <Box x={OUT_X} y={o.y} w={OUT_W} h={OUT_H} kind={at === 3 ? 'owner' : 'card'} title={o.title} lines={[o.line]} />
            </g>
          ))}
          <g className={show(3)}>
            <rect className={styles.chip} x={OUT_X + 40} y={288} width={120} height={24} rx={12} />
            <text className={styles.chipText} x={OUT_X + OUT_W / 2} y={304} textAnchor="middle">
              Export CSV
            </text>
          </g>
        </svg>
      </div>
      <figcaption className={styles.caption} aria-live="polite">
        {STEPS[at].caption}
      </figcaption>
    </figure>
  );
}
