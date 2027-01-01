import { Icon, Popup } from 'semantic-ui-react';
import { Link } from 'react-router-dom';
import styles from './CustomSearchIcon.module.less';

const CustomSearchIcon = () => {
  return (
    <Popup
      content="高级查询"
      trigger={
        <Link to="/query" className={styles.link} aria-label="打开高级查询">
          <Icon name="sliders" link style={{ cursor: 'pointer' }} />
        </Link>
      }
      position="top center"
    />
  );
};

export default CustomSearchIcon;
