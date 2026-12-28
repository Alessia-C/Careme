import type { Response } from 'express';
import {
  PRODUCT_LIMIT_ERROR_CODE,
  PRODUCTS_MAX_PER_USER,
} from '../../shared/products.js';

// The BEFORE INSERT trigger raises its own SQLSTATE, so the API can tell the
// limit from any other insert failure and answer 409.
export function isProductLimitError(error: { code?: string } | null): boolean {
  return error?.code === PRODUCT_LIMIT_ERROR_CODE;
}

export function sendProductLimitReached(res: Response) {
  return res.status(409).json({
    message: `Product limit reached (max ${PRODUCTS_MAX_PER_USER})`,
  });
}
