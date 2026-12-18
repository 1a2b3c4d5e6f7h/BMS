const crypto = require('crypto');

const idempotencyKey = crypto.randomUUID();

const url = 'http://localhost:3001/api/transfers';

const token = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySWQiOiIxIiwiY3VzdG9tZXJJZCI6IjIwIiwicm9sZSI6IkNVU1RPTUVSIiwidG9rZW5WZXJzaW9uIjo4LCJzZXNzaW9uSWQiOiI5YTYwOGE4Zi1mMTBkLTRhYzktYjQ0Zi1mMDFlNWQyNzdhZGUiLCJpYXQiOjE3OTc2Mzc3MjQsImV4cCI6MTc5NzYzODkyNH0.waQIGBEUZLX7GRr9b_w_hvM653om_arXTTRiNAI9QFM';

const body = {
    source_account_id: 14,
    destination_account_number: 'TEST-OWN-21-001',
    amount: '10.00'
};

async function sendTransfer() {
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json',
            'Idempotency-Key': idempotencyKey
        },
        body: JSON.stringify(body)
    });

    return {
        status: response.status,
        body: await response.json()
    };
}

async function runTest() {
    console.log('Idempotency Key:', idempotencyKey);

    const results = await Promise.all([
        sendTransfer(),
        sendTransfer()
    ]);

    console.log('\nRequest results:');
    console.log(JSON.stringify(results, null, 2));
}

runTest().catch(console.error);