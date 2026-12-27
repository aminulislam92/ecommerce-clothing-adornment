-- CreateEnum
CREATE TYPE "ProductType" AS ENUM ('SIMPLE', 'VARIABLE');

-- CreateEnum
CREATE TYPE "AttributeKind" AS ENUM ('TEXT', 'COLOR', 'IMAGE');

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "maxPrice" DECIMAL(10,2) NOT NULL DEFAULT 0,
ADD COLUMN     "type" "ProductType" NOT NULL DEFAULT 'VARIABLE';

-- AlterTable
ALTER TABLE "ProductVariant" ADD COLUMN     "barcode" TEXT,
ADD COLUMN     "costPrice" DECIMAL(10,2),
ADD COLUMN     "image" TEXT,
ADD COLUMN     "isActive" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "label" TEXT,
ADD COLUMN     "lowStockAt" INTEGER,
ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "salePrice" DECIMAL(10,2),
ADD COLUMN     "weight" INTEGER;

-- CreateTable
CREATE TABLE "Attribute" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "kind" "AttributeKind" NOT NULL DEFAULT 'TEXT',
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Attribute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttributeValue" (
    "id" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "hex" TEXT,
    "image" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "AttributeValue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductAttribute" (
    "productId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ProductAttribute_pkey" PRIMARY KEY ("productId","attributeId")
);

-- CreateTable
CREATE TABLE "VariantOption" (
    "variantId" TEXT NOT NULL,
    "attributeId" TEXT NOT NULL,
    "valueId" TEXT NOT NULL,

    CONSTRAINT "VariantOption_pkey" PRIMARY KEY ("variantId","attributeId")
);

-- CreateIndex
CREATE UNIQUE INDEX "Attribute_slug_key" ON "Attribute"("slug");

-- CreateIndex
CREATE INDEX "AttributeValue_attributeId_position_idx" ON "AttributeValue"("attributeId", "position");

-- CreateIndex
CREATE UNIQUE INDEX "AttributeValue_attributeId_value_key" ON "AttributeValue"("attributeId", "value");

-- CreateIndex
CREATE INDEX "ProductAttribute_attributeId_idx" ON "ProductAttribute"("attributeId");

-- CreateIndex
CREATE INDEX "VariantOption_valueId_idx" ON "VariantOption"("valueId");

-- CreateIndex
CREATE INDEX "ProductVariant_productId_position_idx" ON "ProductVariant"("productId", "position");

-- AddForeignKey
ALTER TABLE "AttributeValue" ADD CONSTRAINT "AttributeValue_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "Attribute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttribute" ADD CONSTRAINT "ProductAttribute_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProductAttribute" ADD CONSTRAINT "ProductAttribute_attributeId_fkey" FOREIGN KEY ("attributeId") REFERENCES "Attribute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VariantOption" ADD CONSTRAINT "VariantOption_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "ProductVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "VariantOption" ADD CONSTRAINT "VariantOption_valueId_fkey" FOREIGN KEY ("valueId") REFERENCES "AttributeValue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ===== আগের সাইজ/কালার → অ্যাট্রিবিউট (ডাটা রূপান্তর) =====
INSERT INTO "Attribute" ("id", "name", "slug", "kind", "position")
VALUES ('attr_color', 'কালার', 'color', 'COLOR', 0), ('attr_size', 'সাইজ', 'size', 'TEXT', 1)
ON CONFLICT ("slug") DO NOTHING;

-- সাইজের মান — পরিচিত সাইজ স্বাভাবিক ক্রমে (XS, S, M, L…), সংখ্যা ছোট থেকে বড়
INSERT INTO "AttributeValue" ("id", "attributeId", "value", "position")
SELECT 'av_' || md5('size:' || v), 'attr_size', v,
  CASE upper(v)
    WHEN 'FREE' THEN 0 WHEN 'FREE SIZE' THEN 0 WHEN 'XXS' THEN 1 WHEN 'XS' THEN 2 WHEN 'S' THEN 3 WHEN 'M' THEN 4
    WHEN 'L' THEN 5 WHEN 'XL' THEN 6 WHEN 'XXL' THEN 7 WHEN '2XL' THEN 7 WHEN 'XXXL' THEN 8 WHEN '3XL' THEN 8
    WHEN '4XL' THEN 9 WHEN '5XL' THEN 10
    ELSE CASE WHEN v ~ '^[0-9]{1,3}$' THEN 100 + v::int ELSE 1000 END
  END
FROM (SELECT DISTINCT btrim("size") AS v FROM "ProductVariant" WHERE "size" IS NOT NULL AND btrim("size") <> '') s
ON CONFLICT ("attributeId", "value") DO NOTHING;

-- কালারের মান — পরিচিত নামের রঙ বসানো (বাকিগুলো পরে অ্যাডমিনে)
INSERT INTO "AttributeValue" ("id", "attributeId", "value", "hex", "position")
SELECT 'av_' || md5('color:' || v), 'attr_color', v,
  CASE lower(v)
    WHEN 'black' THEN '#111111' WHEN 'কালো' THEN '#111111'
    WHEN 'white' THEN '#FFFFFF' WHEN 'সাদা' THEN '#FFFFFF'
    WHEN 'red' THEN '#D32F2F' WHEN 'লাল' THEN '#D32F2F'
    WHEN 'maroon' THEN '#7B1E2B' WHEN 'মেরুন' THEN '#7B1E2B'
    WHEN 'pink' THEN '#EC6FA0' WHEN 'গোলাপি' THEN '#EC6FA0'
    WHEN 'blue' THEN '#1E5BB8' WHEN 'নীল' THEN '#1E5BB8'
    WHEN 'navy' THEN '#1B2A4A' WHEN 'নেভি' THEN '#1B2A4A' WHEN 'navy blue' THEN '#1B2A4A'
    WHEN 'sky blue' THEN '#7EC3EB' WHEN 'আকাশি' THEN '#7EC3EB'
    WHEN 'green' THEN '#2E7D32' WHEN 'সবুজ' THEN '#2E7D32'
    WHEN 'olive' THEN '#6B6B2A' WHEN 'অলিভ' THEN '#6B6B2A'
    WHEN 'yellow' THEN '#F2C230' WHEN 'হলুদ' THEN '#F2C230'
    WHEN 'orange' THEN '#EF7D22' WHEN 'কমলা' THEN '#EF7D22'
    WHEN 'purple' THEN '#6A3D9A' WHEN 'বেগুনি' THEN '#6A3D9A'
    WHEN 'brown' THEN '#7A4E2D' WHEN 'বাদামি' THEN '#7A4E2D'
    WHEN 'grey' THEN '#8A8A8A' WHEN 'gray' THEN '#8A8A8A' WHEN 'ধূসর' THEN '#8A8A8A' WHEN 'ছাই' THEN '#8A8A8A'
    WHEN 'beige' THEN '#D9C7A7' WHEN 'cream' THEN '#F3E9D2' WHEN 'অফ হোয়াইট' THEN '#F4F1E8' WHEN 'off white' THEN '#F4F1E8'
    WHEN 'golden' THEN '#C9A227' WHEN 'gold' THEN '#C9A227' WHEN 'সোনালি' THEN '#C9A227'
    WHEN 'silver' THEN '#BFC3C7' WHEN 'রুপালি' THEN '#BFC3C7'
    WHEN 'peach' THEN '#F6B38E' WHEN 'পিচ' THEN '#F6B38E'
    WHEN 'teal' THEN '#1F7A7A' WHEN 'টিল' THEN '#1F7A7A'
    WHEN 'lavender' THEN '#B7A6D9' WHEN 'ল্যাভেন্ডার' THEN '#B7A6D9'
    WHEN 'mauve' THEN '#B784A7' WHEN 'coral' THEN '#F27B6B' WHEN 'berry' THEN '#8E2C5B'
    WHEN 'mustard' THEN '#D4A017' WHEN 'সরিষা' THEN '#D4A017'
    WHEN 'nude pink' THEN '#E8B7A8' WHEN 'rose gold' THEN '#C98F7E' WHEN 'ruby red' THEN '#9B111E'
    WHEN 'oxidized' THEN '#5C5F63' WHEN 'magenta' THEN '#C2185B' WHEN 'turquoise' THEN '#30B5B0'
    WHEN 'mint' THEN '#A8DDC4' WHEN 'wine' THEN '#6D1A36' WHEN 'khaki' THEN '#BDA77A'
    ELSE NULL
  END,
  0
FROM (SELECT DISTINCT btrim("color") AS v FROM "ProductVariant" WHERE "color" IS NOT NULL AND btrim("color") <> '') c
ON CONFLICT ("attributeId", "value") DO NOTHING;

-- কোন পণ্যে কোন অ্যাট্রিবিউট (কালার আগে, তারপর সাইজ — আগের লেখার ক্রম)
INSERT INTO "ProductAttribute" ("productId", "attributeId", "position")
SELECT DISTINCT "productId", 'attr_color', 0 FROM "ProductVariant" WHERE "color" IS NOT NULL AND btrim("color") <> ''
ON CONFLICT DO NOTHING;
INSERT INTO "ProductAttribute" ("productId", "attributeId", "position")
SELECT DISTINCT "productId", 'attr_size', 1 FROM "ProductVariant" WHERE "size" IS NOT NULL AND btrim("size") <> ''
ON CONFLICT DO NOTHING;

INSERT INTO "VariantOption" ("variantId", "attributeId", "valueId")
SELECT "id", 'attr_color', 'av_' || md5('color:' || btrim("color")) FROM "ProductVariant"
WHERE "color" IS NOT NULL AND btrim("color") <> ''
ON CONFLICT DO NOTHING;
INSERT INTO "VariantOption" ("variantId", "attributeId", "valueId")
SELECT "id", 'attr_size', 'av_' || md5('size:' || btrim("size")) FROM "ProductVariant"
WHERE "size" IS NOT NULL AND btrim("size") <> ''
ON CONFLICT DO NOTHING;

-- দেখানোর লেখা আর ক্রম
UPDATE "ProductVariant" SET
  "size" = NULLIF(btrim("size"), ''),
  "color" = NULLIF(btrim("color"), ''),
  "label" = NULLIF(concat_ws(', ', NULLIF(btrim("color"), ''), 'সাইজ ' || NULLIF(btrim("size"), '')), '');
UPDATE "ProductVariant" v SET "position" = r.n - 1
FROM (SELECT "id", row_number() OVER (PARTITION BY "productId" ORDER BY "sku") AS n FROM "ProductVariant") r
WHERE r."id" = v."id";

-- একটাই ভ্যারিয়েন্ট, সাইজ/কালার নেই → সিম্পল পণ্য
UPDATE "Product" p SET "type" = 'SIMPLE'
WHERE (SELECT count(*) FROM "ProductVariant" v WHERE v."productId" = p."id") = 1
  AND NOT EXISTS (SELECT 1 FROM "ProductVariant" v WHERE v."productId" = p."id" AND (v."size" IS NOT NULL OR v."color" IS NOT NULL));

-- কার্ডের দামের রেঞ্জ
UPDATE "Product" p SET "maxPrice" = COALESCE((
  SELECT max(COALESCE(v."salePrice", v."price", p."salePrice", p."basePrice"))
  FROM "ProductVariant" v WHERE v."productId" = p."id" AND v."isActive"
), p."minPrice");
