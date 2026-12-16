import { all } from './database.mjs';

export function walletPaymentName(data) {
  return data.package?.name || (data.items ?? []).map(item=>item.name).join(', ');
}

export async function walletHistory(user, balance) {
  const entries = await all(`
    SELECT id, description, amount, method, date, product_name AS product_name, 'successful' AS status, NULL AS payment_data, rowid AS sequence
    FROM transactions WHERE user=? AND method IN ('wallet','admin adjustment')
    UNION ALL
    SELECT id, 'Wallet payment', -amount, 'wallet', date, '', status, data, NULL
    FROM payments WHERE user=? AND status IN ('pending','failed') AND json_extract(data,'$.method')='wallet'
    ORDER BY date DESC, sequence DESC NULLS LAST
  `, user, user);

  return entries.map(({payment_data,product_name,sequence,...entry})=>{
    const kind = entry.method==='wallet' ? 'purchase' : entry.amount<0 ? 'adjustment'
      : /^refund\b/i.test(entry.description) ? 'refund' : 'added';
    const productName = payment_data ? walletPaymentName(JSON.parse(payment_data))
      : product_name || (kind==='purchase' && entry.description!=='Design purchase' ? entry.description : '');
    const recorded = {...entry,kind,productName,remainingBalance:balance};
    if (entry.status==='successful') balance -= entry.amount;
    return recorded;
  });
}
