'use client';

import { useState } from 'react';
import styles from './Sidebar.module.css';

export default function MainSidebar() {
    const [burgerOpen, setBurgerOpen] = useState<boolean>(false);

    return (
        <>
            <aside
                className={`${styles.sidebar} ${burgerOpen ? styles.open : ''}`}
            ></aside>

            <button
                className={`${styles.burger_button} flex_container column between`}
                onClick={() => {
                    setBurgerOpen((prev) => !prev);
                }}
                style={{
                    left: burgerOpen ? '31vh' : '1vh',
                    transform: burgerOpen ? 'rotate(90deg)' : '',
                }}
            >
                <div />
                <div />
                <div />
            </button>
        </>
    );
}
