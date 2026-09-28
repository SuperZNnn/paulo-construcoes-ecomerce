import styles from './Menu.module.css';

export default function Menu() {
    return (
        <>
            <button className={`${styles.menu} flex_container between column`}>
                <div />
                <div style={{ transitionDelay: '.05s' }} />
                <div style={{ transitionDelay: '.1s' }} />
            </button>
        </>
    );
}
