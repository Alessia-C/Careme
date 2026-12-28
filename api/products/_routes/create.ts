import type { Request, Response } from 'express';
import {
  handleTokenAndBody,
  withAuth,
  type AuthContext,
} from '../../_lib/auth.js';
import { withMethod } from '../../_lib/http.js';
import {
  createUserClient,
  isProductLimitError,
  sendQueryError,
} from '../../_lib/supabase.js';
import {
  PRODUCT_COLUMNS,
  PRODUCTS_MAX_PER_USER,
} from '../../../shared/products.js';
import { parseProductInput } from '../_validation.js';

const LIMIT_REACHED_MESSAGE = `Product limit reached (max ${PRODUCTS_MAX_PER_USER})`;

async function createProduct(
  res: Response,
  auth: AuthContext,
  token: string,
  body: Record<string, unknown>,
) {
  const parsed = parseProductInput(body);
  if (!parsed.ok) {
    return res.status(400).json({ message: parsed.message });
  }
  const { name, brand, category, status, note } = parsed.value;

  // Acts as the caller, so RLS applies. The casts are the same justified
  // exception as the 'profiles' ones: the generated DB types are still empty.
  const supabase = createUserClient(token);

  // Early check, so a user at the limit gets a 409 without an insert. It is
  // not atomic: the BEFORE INSERT trigger is the real limit, and its error is
  // mapped to the same 409 below. head: true reads no rows.
  const { count, error: countError } = await supabase
    .from('products' as never)
    .select('id', { count: 'exact', head: true })
    .eq('user_id', auth.id);
  if (countError) {
    return sendQueryError(res, countError);
  }
  if ((count ?? 0) >= PRODUCTS_MAX_PER_USER) {
    return res.status(409).json({ message: LIMIT_REACHED_MESSAGE });
  }

  // Informative only: there is no unique constraint, so the product is created
  // anyway. The match is exact (case sensitive), and it runs before the insert
  // so the new row cannot match itself.
  const { data: existing, error: duplicateError } = await supabase
    .from('products' as never)
    .select('id')
    .eq('user_id', auth.id)
    .eq('name', name)
    .eq('brand', brand)
    .limit(1)
    .maybeSingle();
  if (duplicateError) {
    return sendQueryError(res, duplicateError);
  }
  // Same reason as the casts above: without generated DB types `existing` has
  // no type. Only the id is read, and it is only echoed back to the caller.
  const duplicateOf = (existing as { id?: string } | null)?.id ?? null;

  // Whitelist: only these fields are inserted, so an id, created_at or
  // user_id in the body can never reach the database. user_id comes from the
  // verified token.
  const { data: product, error } = await supabase
    .from('products' as never)
    .insert({
      user_id: auth.id,
      name,
      brand,
      category,
      status,
      note,
    } as never)
    .select(PRODUCT_COLUMNS)
    .single();
  if (isProductLimitError(error)) {
    return res.status(409).json({ message: LIMIT_REACHED_MESSAGE });
  }
  if (error) {
    return sendQueryError(res, error);
  }

  return res
    .status(201)
    .json({ product, duplicate: duplicateOf !== null, duplicateOf });
}

// The body is checked inside withAuth (the opposite of the usual order) on
// purpose: the handler needs the auth context together with the body.
function handleCreate(req: Request, res: Response, auth: AuthContext) {
  return handleTokenAndBody(req, res, (token, body) =>
    createProduct(res, auth, token, body),
  );
}

export default withMethod('POST', withAuth(handleCreate));
