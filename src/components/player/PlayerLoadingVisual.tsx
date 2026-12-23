import Image from 'next/image';
import styles from './PlayerLoadingVisual.module.css';

type LoadingKind = 'episode' | 'buffering' | 'switching';

export function PlayerLoadingVisual({ kind = 'episode', visible = true, frameVisible = false }: {
  kind?: LoadingKind;
  visible?: boolean;
  frameVisible?: boolean;
}) {
  const message = { episode: 'Loading episode…', buffering: 'Loading scene…', switching: 'Switching source…' }[kind];
  return (
    <div
      className={`${styles.overlay} ${visible ? styles.visible : ''} ${frameVisible ? styles.frameVisible : ''} ${kind === 'buffering' ? styles.buffering : ''}`}
      role={visible ? 'status' : undefined} aria-hidden={!visible}
    >
      <div className={styles.indicator}>
        <span className={styles.mark}>
          <Image src="/brand/pokayori-mark.png" alt="" width={28} height={28} />
        </span>
        <span>{message}</span>
      </div>
    </div>
  );
}
