import styles from './table.module.css';

// rows: [{ cells: string[], actions?: ReactNode }]; the actions cell is rendered last.
const Table = ({ columns, rows }) => {
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          {columns.map((column) => (
            <th key={column}>{column}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(({ cells, actions }) => (
          <tr key={cells.join('|')}>
            {cells.map((cell, i) => (
              <td key={i}>{cell}</td>
            ))}
            {actions && <td className={styles.actions}>{actions}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export default Table;
