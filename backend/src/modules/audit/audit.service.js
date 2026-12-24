
async function createAuditLog(client, event) {
  
    const {
        user_id = null,
        actor_role = null,
        action,
        entity_type = null,
        entity_id = null,
        result,
        details = {},
        ip_address = null,
        user_agent = null
    } = event;

    // 1. Validate required event information.
    if (!action || typeof action !== 'string' || !action.trim()) {
        throw new Error('A valid audit action is required.');
    }

    if (!['SUCCESS', 'FAILURE'].includes(result)) {
        throw new Error('Invalid audit result.');
    }

    if (
        actor_role !== null &&
        !['CUSTOMER', 'EMPLOYEE', 'ADMIN'].includes(actor_role)
    ) {
        throw new Error('Invalid audit actor role.');
    }

    if (
        details === null ||
        typeof details !== 'object' ||
        Array.isArray(details)
    ) {
        throw new Error('Audit details must be an object.');
    }

    // 2. Insert the audit event.
    const auditResult = await client.query(
        `INSERT INTO audit_logs (
            user_id,
            actor_role,
            action,
            entity_type,
            entity_id,
            result,
            details,
            ip_address,
            user_agent
        )
        VALUES (
            $1, $2, $3, $4, $5, $6,
            $7::jsonb, $8, $9
        )
        RETURNING *`,
        [
            user_id,
            actor_role,
            action.trim(),
            entity_type,
            entity_id,
            result,
            JSON.stringify(details),
            ip_address,
            user_agent
        ]
    );

    // 3. Return the created audit record.
    return auditResult.rows[0];
}

module.exports = {
    createAuditLog
};
