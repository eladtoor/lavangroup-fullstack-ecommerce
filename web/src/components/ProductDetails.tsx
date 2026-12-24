'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { toast } from 'react-toastify';
import { FaPhone, FaWhatsapp } from 'react-icons/fa';
import { auth } from '@/lib/firebase';
import { useAppDispatch, useAppSelector } from '@/lib/redux/hooks';
import { addToCart } from '@/lib/redux/slices/cartSlice';
import { saveCartToFirestore } from '@/utils/cartUtils';
import { cleanDescription } from '@/lib/utils/textUtils';
import { attrEffective, attrRegular, baseEffective, baseRegular, withVat } from '@/lib/utils/pricing';
import { productAlias } from '@/lib/product-aliases';

type ProductVariation = {
  attributes: Record<string, { value: string; price: number; salePrice?: number }>;
};

export type Product = {
  _id: string;
  שם: string;
  'תיאור קצר'?: string;
  תיאור?: string;
  תמונות?: string;
  'מחיר רגיל': number;
  'מחיר מבצע'?: number;
  'מק"ט'?: string;
  סוג: 'simple' | 'variable';
  variations?: ProductVariation[];
  quantities?: number[];
  materialGroup?: 'Colors and Accessories' | 'Powders' | 'Gypsum and Tracks';
  allowComments?: boolean;
  [key: string]: any;
};

const materialGroupTranslations = {
  'Colors and Accessories': 'צבעים ומוצרים נלווים',
  Powders: 'אבקות (דבקים וטייח)',
  'Gypsum and Tracks': 'גבס ומסלולים',
} as const;

const CONTACT_PHONE = '050-5342813';
const WHATSAPP_NUMBER = '972505342813';

function isProbablyUrl(value?: string) {
  if (!value) return false;
  return /^https?:\/\//i.test(value);
}

export default function ProductDetails({
  product,
  mode,
  priority = false,
  onClose,
}: {
  product: Product;
  mode: 'modal' | 'page';
  priority?: boolean;
  onClose?: () => void;
}) {
  const dispatch = useAppDispatch();
  const router = useRouter();
  const user = useAppSelector((state) => state.user?.user);
  const cartItems = useAppSelector((state) => state.cart?.cartItems || []);

  const isDigitalCatalog = isProbablyUrl(product['תיאור']);

  const productMaterialGroup = useMemo(() => {
    if (!product.materialGroup) return null;
    return materialGroupTranslations[product.materialGroup] || product.materialGroup;
  }, [product.materialGroup]);

  const [selectedAttributes, setSelectedAttributes] = useState<Record<string, string>>({});
  // Products sold only in fixed packs (e.g. קלסימו X in packs of 4, gypsum boards) list the allowed
  // pack sizes in `quantities`. Preselect the smallest pack so the customer can add to cart immediately.
  const packSizes = useMemo(
    () => (product.quantities || []).filter((q) => Number(q) > 0).map(Number).sort((a, b) => a - b),
    [product.quantities]
  );
  const isPackProduct = packSizes.length > 0;
  const [selectedQuantity, setSelectedQuantity] = useState<number | null>(
    isPackProduct ? packSizes[0] : 1
  );
  const [updatedPrice, setUpdatedPrice] = useState(baseEffective(product));
  const [totalPrice, setTotalPrice] = useState(baseEffective(product) * (selectedQuantity || 1));
  const [originalPrice, setOriginalPrice] = useState(baseRegular(product));
  // Product has a purchasable base price (regular or sale).
  const hasBasePrice = baseEffective(product) > 0;
  const [, setHasDiscount] = useState(false);
  const [disableAddToCart, setDisableAddToCart] = useState(false);
  const [, setDiscountPercentage] = useState(0);
  const [craneUnload, setCraneUnload] = useState<boolean | null>(null);
  const [comment, setComment] = useState('');

  // Check if product has pricing through variations (even without מחיר רגיל)
  const hasVariationPricing = useMemo(() => {
    if (!product.variations || product.variations.length === 0) return false;
    return product.variations.some((v) =>
      Object.values(v.attributes || {}).some((attr) => attrEffective(attr) > 0)
    );
  }, [product.variations]);

  // Scroll to top when component mounts (for page mode)
  useEffect(() => {
    if (mode === 'page') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [mode, product._id]);

  // Save cart to Firestore whenever it changes
  useEffect(() => {
    if (cartItems.length > 0) {
      saveCartToFirestore(cartItems);
    }
  }, [cartItems]);

  const calculateTotalPrice = (attrs: Record<string, string>, quantity: number | null) => {
    const effectiveQuantity = quantity || 1;
    // listPrice = what the customer would pay without any sale (shown struck through);
    // updatedPriceTemp = the price actually charged before the personal discount.
    let listPrice = baseRegular(product) || baseEffective(product);
    let updatedPriceTemp = baseEffective(product);

    const discountInfo = user?.productDiscounts?.find(
      (d: any) => d.productId === product._id
    );
    const discount = discountInfo ? parseFloat(discountInfo.discount) : 0;
    setDiscountPercentage(discount);
    setHasDiscount(discount > 0);

    if (product.variations && product.variations.length > 0) {
      for (const variation of product.variations) {
        const attributes = variation.attributes;
        let match = true;

        for (const [key, selectedValue] of Object.entries(attrs)) {
          if (!attributes || !attributes[key] || attributes[key].value !== selectedValue) {
            match = false;
            break;
          }
        }

        if (match) {
          for (const attribute of Object.values(attributes || {})) {
            if (attribute) {
              updatedPriceTemp += attrEffective(attribute);
              listPrice += attrRegular(attribute) || attrEffective(attribute);
            }
          }
          break;
        }
      }
    }

    const finalPrice = updatedPriceTemp - (updatedPriceTemp * discount) / 100;
    setOriginalPrice(Math.max(listPrice, updatedPriceTemp));
    setUpdatedPrice(finalPrice);
    setTotalPrice(finalPrice * effectiveQuantity);
  };

  // Init defaults for variable products
  useEffect(() => {
    if (product && Array.isArray(product.variations) && product.variations.length > 0) {
      const attributeOptions: Record<string, Set<string>> = {};
      const defaultAttributes: Record<string, string> = {};

      product.variations.forEach((variation) => {
        const attributes = variation.attributes;
        if (attributes && typeof attributes === 'object') {
          for (const [key, { value }] of Object.entries(attributes)) {
            if (!attributeOptions[key]) {
              attributeOptions[key] = new Set();
            }
            attributeOptions[key].add(value);
          }
        }
      });

      Object.entries(attributeOptions).forEach(([attributeName, values]) => {
        defaultAttributes[attributeName] = [...values][0];
      });

      setSelectedAttributes(defaultAttributes);
      calculateTotalPrice(defaultAttributes, selectedQuantity);
    } else {
      calculateTotalPrice({}, selectedQuantity);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product]);

  const renderVariationAttributes = () => {
    if (!product.variations || product.variations.length === 0) return null;

    const attributeOptions: Record<string, Set<string>> = {};

    product.variations.forEach((variation) => {
      const attributes = variation.attributes;
      if (attributes && typeof attributes === 'object') {
        for (const [key, { value }] of Object.entries(attributes)) {
          if (!attributeOptions[key]) {
            attributeOptions[key] = new Set();
          }
          attributeOptions[key].add(value);
        }
      }
    });

    return Object.entries(attributeOptions).map(([attributeName, values]) => (
      <div key={attributeName} className="space-y-3 w-full">
        <h4 className="text-sm font-medium text-gray-700">{attributeName}:</h4>
        <div className="flex gap-2 flex-wrap">
          {[...values].map((value) => (
            <label
              key={value}
              className={`px-4 py-2 border rounded-lg cursor-pointer transition-all ${
                selectedAttributes[attributeName] === value
                  ? 'bg-lavan-navy text-white border-lavan-navy shadow-sm'
                  : 'bg-white hover:bg-lavan-sand2 border-lavan-line hover:border-lavan-gold'
              }`}
            >
              <input
                type="radio"
                name={attributeName}
                value={value}
                checked={selectedAttributes[attributeName] === value}
                onChange={() => {
                  setSelectedAttributes((prev) => {
                    const next = { ...prev, [attributeName]: value };
                    calculateTotalPrice(next, selectedQuantity);
                    return next;
                  });
                }}
                className="hidden"
              />
              {value}
            </label>
          ))}
        </div>
      </div>
    ));
  };

  const handleQuantityChange = (quantity: number) => {
    setSelectedQuantity(quantity);
    setDisableAddToCart(false);
    calculateTotalPrice(selectedAttributes, quantity);
  };

  const handleClose = () => {
    if (onClose) return onClose();
    router.back();
  };

  const handleAddToCart = () => {
    if (!auth.currentUser) {
      toast.error('יש להתחבר כדי להוסיף מוצרים לעגלה');
      return;
    }

    if (product.quantities && product.quantities.length > 0 && !selectedQuantity) {
      toast.error('אנא בחר כמות לפני הוספה לעגלה.');
      return;
    }

    if (product.materialGroup === 'Gypsum and Tracks' && craneUnload === null) {
      toast.error('אנא בחר האם דרושה פריקת מנוף.');
      return;
    }

    const hasComment = Boolean(product.allowComments && comment.trim() !== '');
    let uniqueId = product._id;

    if (product.variations && Object.keys(selectedAttributes).length > 0) {
      const attributesString = Object.entries(selectedAttributes)
        .map(([key, value]) => `${key}:${value}`)
        .join('|');
      uniqueId += `|${attributesString}`;
    }

    if (hasComment) {
      uniqueId += `|comment:${comment}`;
    }

    const selectedAttributeString = Object.entries(selectedAttributes)
      .map(([, value]) => value)
      .join(' - ');

    const fullProductName = selectedAttributeString
      ? `${product.שם} - ${selectedAttributeString}`
      : product.שם;

    const enrichedSelectedAttributes: Record<string, { value: string; price: number }> = {};

    if (product.variations && Array.isArray(product.variations)) {
      for (const variation of product.variations) {
        const match = Object.entries(selectedAttributes).every(([key, value]) => {
          return variation.attributes?.[key]?.value === value;
        });

        if (match) {
          Object.entries(selectedAttributes).forEach(([key, value]) => {
            const price = attrEffective(variation.attributes?.[key]);
            enrichedSelectedAttributes[key] = { value, price };
          });
          break;
        }
      }
    } else {
      Object.entries(selectedAttributes).forEach(([key, value]) => {
        enrichedSelectedAttributes[key] = { value, price: 0 };
      });
    }

    const cleanCartItem = {
      _id: product._id,
      productId: product._id,
      sku: product['מק"ט'] || '',
      name: fullProductName,
      baseName: product.שם,
      cartItemId: uniqueId,
      quantity: selectedQuantity || 1,
      price: totalPrice,
      unitPrice: updatedPrice,
      packageSize: selectedQuantity || 1,
      selectedAttributes: enrichedSelectedAttributes,
      comment: hasComment ? comment : '',
      image: product.תמונות || '',
      craneUnload: product.materialGroup === 'Gypsum and Tracks' ? craneUnload : null,
      quantities: product.quantities || [],
      materialGroup: product.materialGroup || '',
    };

    dispatch(addToCart(cleanCartItem));
    setComment('');
    toast.success('המוצר נוסף לעגלה בהצלחה');

    if (mode === 'modal') {
      handleClose();
    }
  };

  const content = (
    <div className={mode === 'modal' ? 'bg-white w-11/12 max-w-md p-4 sm:p-6 rounded-lg shadow-lg relative max-h-[80vh] sm:max-h-[90vh] overflow-y-auto z-[1100]' : 'grid grid-cols-1 lg:grid-cols-2 gap-8'}>
      {mode === 'modal' && (
        <button
          className="absolute top-2 right-2 text-gray-600 hover:text-gray-900 text-xl"
          onClick={handleClose}
          aria-label="סגור חלון מוצר"
          title="סגור"
        >
          &times;
        </button>
      )}

      {/* Image Section - Left Column on Desktop */}
      {mode === 'page' && product.תמונות && (
        <div className="bg-lavan-sand2 p-4 border border-lavan-line">
          <div className="relative w-full h-[500px]">
            <Image
              src={
                product.תמונות && typeof product.תמונות === 'string' && product.תמונות.includes('cloudinary.com') && product.תמונות.includes('/upload/')
                  ? product.תמונות.replace(/\/upload\/([^\/]*\/)?/, '/upload/f_auto,q_auto:best,w_600,c_limit/')
                  : product.תמונות
              }
              alt={`${product.שם}${product['תיאור קצר'] ? ' - ' + product['תיאור קצר'].slice(0, 100) : ''} | לבן גרופ`}
              title={product.שם}
              fill
              priority={priority}
              className="object-contain"
              sizes="(max-width: 768px) 100vw, 600px"
            />
          </div>
        </div>
      )}

      {/* Product Info Section - Right Column on Desktop */}
      <div className="flex flex-col">
        {mode === 'modal' && (
          <>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-800 text-center">
              {product.שם}
            </h1>
            {product.תמונות && (
              <div className="relative w-28 h-28 sm:w-32 sm:h-32 mx-auto mt-4">
                <Image
                  src={
                    product.תמונות && typeof product.תמונות === 'string' && product.תמונות.includes('cloudinary.com') && product.תמונות.includes('/upload/')
                      ? product.תמונות.replace(/\/upload\/([^\/]*\/)?/, '/upload/f_auto,q_auto:good,w_128,h_128,c_limit/')
                      : product.תמונות
                  }
                  alt={`${product.שם}${product['תיאור קצר'] ? ' - ' + product['תיאור קצר'].slice(0, 100) : ''} | לבן גרופ`}
                  title={product.שם}
                  fill
                  priority={priority}
                  className="object-contain rounded-none sm:rounded-full"
                  sizes="(max-width: 640px) 112px, 128px"
                />
              </div>
            )}
          </>
        )}

        {mode === 'page' && (
          <h1 className="text-3xl md:text-4xl font-normal text-lavan-navy mb-4">
            {product.שם}
          </h1>
        )}

        {mode === 'page' && productAlias(product._id) && (
          <p className="text-sm text-gray-600 mb-3">
            {productAlias(product._id)!.brand && <>יצרן: {productAlias(product._id)!.brand} · </>}
            ידוע גם בשם: {productAlias(product._id)!.aka.join(', ')}
          </p>
        )}

        {productMaterialGroup && (
          <div className="mb-4">
            <span className="inline-flex items-center bg-lavan-sand text-lavan-navy border border-lavan-line px-4 py-1.5 text-sm font-medium">
              {productMaterialGroup}
            </span>
          </div>
        )}

        {isDigitalCatalog ? (
          <p className={mode === 'modal' ? 'text-center text-blue-600 mt-2' : 'text-blue-600 mb-6'}>
            <a
              href={product['תיאור']}
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-blue-700 font-medium"
              title={`פתח קטלוג: ${product.שם}`}
            >
              לחץ כאן לצפייה בקטלוג
            </a>
          </p>
        ) : (
          <p className={mode === 'modal' ? 'text-center text-gray-600 mt-2' : 'text-gray-600 mb-6 leading-relaxed'}>
            {cleanDescription(product['תיאור'] || product['תיאור קצר'], mode === 'modal' ? 200 : 500)}
          </p>
        )}

        {!isDigitalCatalog && (
          <div className={mode === 'modal' ? '' : 'bg-white border border-lavan-line p-6 space-y-6'}>
            {/* Price Section */}
            <div className={mode === 'modal' ? 'mt-3 sm:mt-4 text-center' : ''}>
              {!hasBasePrice && !hasVariationPricing ? (
                <div className="space-y-3">
                  <p className="text-xl font-semibold text-gray-800">
                    פנה אלינו להצעת מחיר
                  </p>
                  <a
                    href={`tel:${CONTACT_PHONE.replace(/-/g, '')}`}
                    className="inline-flex items-center gap-2 text-lg text-blue-600 hover:text-blue-700 font-medium"
                  >
                    <FaPhone className="text-blue-600" />
                    {CONTACT_PHONE}
                  </a>
                  <p className="text-gray-600">או בוואצפ</p>
                  <a
                    href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`שלום, אשמח לקבל הצעת מחיר עבור המוצר: ${product.שם}`)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 bg-green-500 hover:bg-green-600 text-white px-6 py-3 rounded-lg font-medium transition-all shadow-md hover:shadow-lg"
                  >
                    <FaWhatsapp className="text-xl" />
                    שלח הודעה בוואצאפ
                  </a>
                </div>
              ) : originalPrice > updatedPrice + 0.005 ? (
                <div className="space-y-1">
                  <p className="text-lg text-gray-500 line-through">
                    ₪{withVat(originalPrice * (selectedQuantity || 1)).toFixed(2)}
                  </p>
                  <div className={`flex flex-wrap items-baseline gap-x-3 ${mode === 'modal' ? 'justify-center' : ''}`}>
                    <p className="text-3xl font-bold text-red-600">
                      ₪{withVat(totalPrice).toFixed(2)}
                    </p>
                    <span className="text-sm text-gray-500 whitespace-nowrap">כולל מע״מ</span>
                    <span className="inline-flex items-center rounded-full bg-red-100 text-red-700 px-3 py-1 text-sm font-semibold">
                      {Math.round((1 - updatedPrice / originalPrice) * 100)}% הנחה
                    </span>
                  </div>
                  <p className="text-sm text-gray-500">₪{totalPrice.toFixed(2)} לפני מע״מ</p>
                  <p className="text-sm text-gray-600">
                    {isPackProduct && selectedQuantity
                      ? `לאריזה של ${selectedQuantity} יח' (₪${withVat(totalPrice / selectedQuantity).toFixed(2)} ליחידה)`
                      : 'ליחידה'}
                  </p>
                </div>
              ) : (
                <div>
                  <p className={`flex flex-wrap items-baseline gap-x-3 ${mode === 'modal' ? 'justify-center' : ''}`}>
                    <span className="text-3xl font-bold text-gray-900">₪{withVat(totalPrice).toFixed(2)}</span>
                    <span className="text-sm text-gray-500 whitespace-nowrap">כולל מע״מ</span>
                  </p>
                  <p className="text-sm text-gray-500">₪{totalPrice.toFixed(2)} לפני מע״מ</p>
                  <p className="text-sm text-gray-600 mt-1">
                    {isPackProduct && selectedQuantity
                      ? `לאריזה של ${selectedQuantity} יח' (₪${withVat(totalPrice / selectedQuantity).toFixed(2)} ליחידה)`
                      : 'ליחידה'}
                  </p>
                </div>
              )}
            </div>

            {/* Only show product options when price is not 0 or has variation pricing */}
            {(hasBasePrice || hasVariationPricing) && (
              <>
                {/* Divider */}
                {(product.סוג === 'variable' || (product.quantities && product.quantities.length > 0)) && (
                  <div className={mode === 'modal' ? 'hidden' : 'border-t border-gray-200'}></div>
                )}

                {/* Attributes */}
                {product.סוג === 'variable' && (
                  <div className={mode === 'modal' ? 'mt-3 sm:mt-4' : ''}>
                    <h3 className={mode === 'modal' ? 'font-semibold text-gray-800 text-center mb-2' : 'font-semibold text-gray-900 mb-3'}>
                      בחר מאפיין:
                    </h3>
                    <div className={mode === 'modal' ? 'flex flex-wrap justify-center gap-3' : ''}>{renderVariationAttributes()}</div>
                  </div>
                )}

                {/* Quantity */}
                {isPackProduct && (
                  <div className={mode === 'modal' ? 'mt-3 sm:mt-4 text-center' : ''}>
                    <h3 className={mode === 'modal' ? 'font-semibold text-gray-800' : 'font-semibold text-gray-900 mb-1'}>
                      {packSizes.length > 1 ? 'בחר גודל אריזה:' : 'גודל אריזה:'}
                    </h3>
                    <p className={mode === 'modal' ? 'text-xs text-gray-500 mb-1' : 'text-sm text-gray-500 mb-3'}>
                      מוצר זה נמכר באריזות בלבד
                    </p>
                    <div className={mode === 'modal' ? 'flex gap-2 mt-2 flex-wrap justify-center' : 'flex gap-2 flex-wrap'}>
                      {packSizes.map((quantity) => (
                        <label
                          key={quantity}
                          className={`px-4 py-2 border-2 rounded-lg cursor-pointer transition-all font-semibold ${
                            selectedQuantity === quantity
                              ? 'bg-lavan-sand text-lavan-navy border-lavan-gold shadow-sm'
                              : 'bg-white text-lavan-navy hover:bg-lavan-sand2 border-lavan-line hover:border-lavan-gold'
                          }`}
                        >
                          <input
                            type="radio"
                            name="quantity"
                            value={quantity}
                            checked={selectedQuantity === quantity}
                            onChange={() => handleQuantityChange(quantity)}
                            className="hidden"
                          />
                          {quantity} יח'
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {/* Crane Unload */}
                {product.materialGroup === 'Gypsum and Tracks' && (
                  <div className={mode === 'modal' ? 'mt-3 sm:mt-4 text-center' : ''}>
                    <h3 className={mode === 'modal' ? 'font-semibold text-gray-800' : 'font-semibold text-gray-900 mb-3'}>
                      פריקת מנוף:
                    </h3>
                    <div className={mode === 'modal' ? 'flex gap-2 mt-2 justify-center' : 'flex gap-2'}>
                      <label
                        className={`px-4 py-2 border rounded-lg cursor-pointer transition-all ${
                          craneUnload === true ? 'bg-lavan-navy text-white border-lavan-navy' : 'bg-white hover:bg-lavan-sand2 border-lavan-line'
                        }`}
                      >
                        <input
                          type="radio"
                          name="craneUnload"
                          checked={craneUnload === true}
                          onChange={() => setCraneUnload(true)}
                          className="hidden"
                        />
                        כן
                      </label>
                      <label
                        className={`px-4 py-2 border rounded-lg cursor-pointer transition-all ${
                          craneUnload === false ? 'bg-lavan-navy text-white border-lavan-navy' : 'bg-white hover:bg-lavan-sand2 border-lavan-line'
                        }`}
                      >
                        <input
                          type="radio"
                          name="craneUnload"
                          checked={craneUnload === false}
                          onChange={() => setCraneUnload(false)}
                          className="hidden"
                        />
                        לא
                      </label>
                    </div>
                  </div>
                )}

                {/* Comment */}
                {product.allowComments && (
                  <div className={mode === 'modal' ? 'mt-3 sm:mt-4' : ''}>
                    <h3 className={mode === 'modal' ? 'font-semibold text-gray-800 text-center mb-2' : 'font-semibold text-gray-900 mb-3'}>
                      הערה להזמנה (אופציונלי):
                    </h3>
                    <textarea
                      value={comment}
                      onChange={(e) => setComment(e.target.value)}
                      className={mode === 'modal' ? 'w-full border border-gray-300 rounded-md p-3 text-gray-800' : 'w-full border border-gray-300 rounded-lg p-3 text-gray-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent'}
                      placeholder="כתוב הערה..."
                      rows={3}
                    />
                  </div>
                )}
              </>
            )}

            {/* Divider before button */}
            {mode === 'page' && (hasBasePrice || hasVariationPricing) && <div className="border-t border-gray-200"></div>}

            {/* Actions - Hide when price is 0 and no variation pricing */}
            {(hasBasePrice || hasVariationPricing) && (
              <div className={mode === 'modal' ? 'mt-4' : ''}>
                <button
                  onClick={handleAddToCart}
                  disabled={disableAddToCart}
                  className={`w-full py-4 rounded-lg font-bold transition-all text-lg ${
                    disableAddToCart
                      ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
                      : 'bg-lavan-navy hover:bg-lavan-navy3 text-white shadow-md hover:shadow-lg'
                  }`}
                  title="הוסף לעגלה"
                >
                  הוסף לעגלה
                </button>
              </div>
            )}

            {/* Quote / technical consultation: opens the lead form with this product pre-filled.
                Also the path to buy products that have no list price yet. */}
            {mode === 'page' && (
              <a
                href={`/contact?product=${encodeURIComponent(String(product['שם'] || ''))}`}
                className="mt-3 flex w-full items-center justify-center rounded-lg border border-lavan-gold py-3 font-bold text-lavan-goldD hover:bg-lavan-sand2 transition"
                title="הצעת מחיר לכמות או ייעוץ טכני על המוצר"
              >
                הצעת מחיר לכמות / ייעוץ טכני
              </a>
            )}
            {mode === 'page' && (hasBasePrice || hasVariationPricing) && (
              <a
                href={`https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`שלום, יש לי שאלה על המוצר: ${product.שם}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-green-600 py-3 font-bold text-green-700 hover:bg-green-50 transition"
              >
                <FaWhatsapp aria-hidden="true" />
                שאלה על המוצר בוואטסאפ
              </a>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (mode === 'page') {
    return (
      <div className="bg-white rounded-xl shadow-lg border border-gray-200 p-5 md:p-8">
        {content}
      </div>
    );
  }

  // modal
  return (
    <div
      className="fixed inset-0 bg-black bg-opacity-60 sm:bg-opacity-50 flex items-center justify-center z-[1000] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      {content}
    </div>
  );
}


