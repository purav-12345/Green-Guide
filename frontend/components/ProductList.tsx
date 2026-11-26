"use client";

import { useState } from 'react';
import ProductModal from './ProductModal';

// Define the Product interface
interface Product {
    product_id: string;
    product_name: string;
    raw_materials: string;
    raw_materials_score: number;
    manufacturing_score: number;
    transportation_score: number;
    usage_score: number;
    disposal_score: number;
    total_impact_score: number;
    carbon_footprint: number;
    water_footprint: number;
    category: string;
    brand_name: string;
    price: number;
}

interface ProductListProps {
    products: Product[];
}

const ProductList: React.FC<ProductListProps> = ({ products }) => {
    const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

    const handleProductClick = async (productId: string) => {
        try {
            const response = await fetch(`http://localhost:5000/products/${productId}`);
            if (!response.ok) throw new Error('Failed to fetch product details');
            const data = await response.json();
            setSelectedProduct(data);
        } catch (error) {
            console.error('Error fetching product details:', error);
        }
    };

    return (
        <div>
            <h2>Product List</h2>
            <ul>
                {products.map((product) => (
                    <li key={product.product_id}>
                        <button onClick={() => handleProductClick(product.product_id)}>
                            {product.product_name}
                        </button>
                    </li>
                ))}
            </ul>

            {selectedProduct && (
                <ProductModal product={selectedProduct} onClose={() => setSelectedProduct(null)} />
            )}
        </div>
    );
};

export default ProductList;
