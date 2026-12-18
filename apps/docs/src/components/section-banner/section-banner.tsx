import { BannerShader } from './banner-shader';
import styles from './section-banner.module.css';

interface SectionBannerProps {
  title: string;
}

export function SectionBanner({ title }: SectionBannerProps) {
  return (
    <div className={`site-gutter ${styles.banner}`} data-pagefind-ignore="all">
      <BannerShader />
      <div className={`site-container ${styles.inner}`}>
        <p className={styles.title}>{title}</p>
      </div>
    </div>
  );
}
