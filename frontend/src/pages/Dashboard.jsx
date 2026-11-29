import { useState } from 'react';
import AccountSummary from '../components/AccountSummary';

function Dashboard() {
    const [balance, setBalance] = useState(5000);

    return (
        <main>
            <h1>Bank Management System</h1>

            <AccountSummary
                balance={balance}
                accountType="SAVINGS"
                accountNumber="TEST-OWN-20-001"
            />

            <button onClick={() => setBalance(current => current - 500)}>
                Simulate Withdrawal of 500
            </button>
        </main>
    );
}

export default Dashboard;