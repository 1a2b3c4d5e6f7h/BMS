function AccountSummary({ balance, accountType, accountNumber }) {
    return (
        <section>
            <h2>Account Summary</h2>

            <p>Account Number: {accountNumber}</p>
            <p>Account Type: {accountType}</p>
            <h3>Available Balance: {balance}</h3>
        </section>
    );
}

export default AccountSummary;