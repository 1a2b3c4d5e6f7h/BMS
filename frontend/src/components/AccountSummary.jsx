
function AccountSummary({ summary }) {
    return (
        <section>
            <h2>Account Summary</h2>

            <p>Account Number: {summary.account_number}</p>
            <p>Account Type: {summary.account_type}</p>
            <p>Account Status: {summary.status}</p>
            <p>Account Balance: {summary.balance}</p>

            <h3>Customer Information</h3>

            <p>Customer Name: {summary.full_name}</p>
            <p>Customer ID: {summary.customer_id}</p>

            <h3>Transaction Information</h3>

            <p>Total Transactions: {summary.transaction_count}</p>

            {summary.last_transaction_date ? (
                <>
                    <p>
                        Last Transaction Type: {summary.last_transaction_type}
                    </p>

                    <p>
                        Last Transaction Amount: {summary.last_transaction_amount}
                    </p>

                    <p>
                        Last Transaction Date:{' '}
                        {new Date(
                            summary.last_transaction_date
                        ).toLocaleString()}
                    </p>
                </>
            ) : (
                <p>No transactions have been recorded for this account.</p>
            )}
        </section>
    );
}

export default AccountSummary;
