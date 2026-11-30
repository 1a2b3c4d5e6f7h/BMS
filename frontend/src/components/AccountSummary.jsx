function AccountSummary({ balance, accountNumber }) {
    return (
        <section>
            <h2>Account Summary</h2>

            <p>Account Number: {accountNumber}</p>

            <h3>Available Balance: {balance}</h3>
        </section>
    );
}

export default AccountSummary;