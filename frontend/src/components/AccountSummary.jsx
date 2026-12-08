
function AccountSummary({ summary }) {
    return (
        <section className="account-summary">

            {/* Main account information */}
            <div className="balance-card">
                <div>
                    <span className="balance-label">Available Balance</span>
                    <h2 className="account-balance">
                        {summary.balance}
                    </h2>
                </div>

                <span className={`account-status ${summary.status?.toLowerCase()}`}>
                    {summary.status}
                </span>
            </div>


            {/* Account details */}
            <div className="summary-details-grid">

                <article className="summary-detail-card">
                    <h3>Account Information</h3>

                    <div className="summary-row">
                        <span>Account Number</span>
                        <strong>{summary.account_number}</strong>
                    </div>

                    <div className="summary-row">
                        <span>Account Type</span>
                        <strong>{summary.account_type}</strong>
                    </div>

                    <div className="summary-row">
                        <span>Account Status</span>
                        <strong>{summary.status}</strong>
                    </div>
                </article>


                {/* Customer information */}
                <article className="summary-detail-card">
                    <h3>Customer Information</h3>

                    <div className="summary-row">
                        <span>Customer Name</span>
                        <strong>{summary.full_name}</strong>
                    </div>

                    <div className="summary-row">
                        <span>Customer ID</span>
                        <strong>{summary.customer_id}</strong>
                    </div>
                </article>


                {/* Transaction information */}
                <article className="summary-detail-card">
                    <h3>Transaction Information</h3>

                    <div className="summary-row">
                        <span>Total Transactions</span>
                        <strong>{summary.transaction_count}</strong>
                    </div>

                    {summary.last_transaction_date ? (
                        <>
                            <div className="summary-row">
                                <span>Last Transaction</span>
                                <strong>{summary.last_transaction_type}</strong>
                            </div>

                            <div className="summary-row">
                                <span>Last Amount</span>
                                <strong>{summary.last_transaction_amount}</strong>
                            </div>

                            <div className="summary-row">
                                <span>Last Transaction Date</span>
                                <strong>
                                    {new Date(
                                        summary.last_transaction_date
                                    ).toLocaleString()}
                                </strong>
                            </div>
                        </>
                    ) : (
                        <p className="no-transactions">
                            No transactions have been recorded for this account.
                        </p>
                    )}
                </article>

            </div>
        </section>
    );
}

export default AccountSummary;
