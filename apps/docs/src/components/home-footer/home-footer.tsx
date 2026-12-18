import styles from './home-footer.module.css';

export function HomeFooter() {
  return (
    <footer className={`site-gutter ${styles.footer}`}>
      <div className={`site-container ${styles.row}`}>
        <p aria-hidden="true" className={styles.wordmark}>
          shaders
        </p>
      </div>
    </footer>
  );
}
