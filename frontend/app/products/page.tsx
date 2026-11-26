"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Leaf, DollarSign, Star, Search, ShoppingCart } from "lucide-react";
import src from "../../public/images/logo.png";
import ProductModal from "@/components/ProductModal";
import Image from "next/image";
import { UserButton, useUser } from "@clerk/nextjs";
import Link from "next/link";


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

export default function Home() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All Categories");
  const [ecoScoreFilter, setEcoScoreFilter] = useState([0]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const { user } = useUser();

  // Fetch all products initially
  useEffect(() => {
    const fetchProducts = async () => {
      try {
        setLoading(true);
        const response = await fetch("http://localhost:5000/api/products");
        if (!response.ok) throw new Error("Failed to fetch products");
        const data = await response.json();
        setProducts(data);
        setFilteredProducts(data);
        setError(null);
      } catch (error) {
        console.error("Error fetching products:", error);
        setError("Failed to load products");
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();
  }, []);

  const handleAddToCart = async (product : Product) => {
    if(user) {
      try {
        setIsAdding(true)
        setError(null)
        
        const response = await fetch(`http://localhost:5000/api/user/cart/${user.fullName}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ product }),
        })
        
        if (!response.ok) {
          throw new Error('Failed to add item to cart')
        }
  
        // Optionally update local cart state here if needed
        console.log('Item added to cart successfully')
        
        // You can also trigger a refetch of the cart if you want to update UI immediately
        // setCart(updatedCart)
      } catch (err) {
        console.error('Error adding to cart', err)
        setError('Failed to add item to cart. Please try again later.')
      } finally {
        setIsAdding(false)
      }
    }
    
  }

  // Apply filters locally instead of making API calls
  useEffect(() => {
    let filtered = [...products];

    // Apply search filter
    if (searchTerm) {
      filtered = filtered.filter(
        (product) =>
          product.product_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          product.brand_name.toLowerCase().includes(searchTerm.toLowerCase())
      );
    }

    // Apply category filter
    if (categoryFilter !== "All Categories") {
      filtered = filtered.filter((product) => product.category === categoryFilter);
    }

    // Apply eco score filter
    if (ecoScoreFilter[0] > 0) {
      filtered = filtered.filter(
        (product) => product.total_impact_score >= ecoScoreFilter[0]
      );
    }

    setFilteredProducts(filtered);
  }, [searchTerm, categoryFilter, ecoScoreFilter, products]);

  const handleOpenModal = async (product_id: string) => {
    try {
      const response = await fetch(`http://localhost:5000/api/products/${product_id}`);
      if (!response.ok) throw new Error("Failed to fetch product details");
      const data = await response.json();
      setSelectedProduct(data);
      setIsModalOpen(true);
    } catch (error) {
      console.error("Error fetching product details:", error);
    }
  };

  const handleCloseModal = () => {
    setIsModalOpen(false);
    setSelectedProduct(null);
  };

  const categories = Array.from(new Set(products.map((p) => p.category)));

  if (loading) {
    return <div className="container py-8">Loading products...</div>;
  }

  if (error) {
    return <div className="container py-8 text-red-500">{error}</div>;
  }

  return (
    <div className="min-h-screen bg-gray-100 w-full">
      <nav className="bg-white shadow-md">
        <div className="pl-4 pr-8 py-4 flex justify-between items-center">
          <Link href="/home"><Image src={src} alt="Green Guide" className="w-48 ml-4" /></Link>
          <div className="flex items-center space-x-4">
            <Input
              type="text"
              placeholder="Search products..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-64"
            />
            <Button variant="outline">
              <Search className="h-4 w-4 mr-2" />
              Search
            </Button>
            <Link href="/cart">
              <Button variant="outline" className="bg-emerald-600">
                  <ShoppingCart color="#ffffff" />
              </Button>
            </Link>
            <UserButton />
          </div>
        </div>
      </nav>

      <div className="pb-8 pr-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="space-y-4 bg-white min-h-screen px-4 py-8">
            <h2 className="text-xl font-semibold">Filters</h2>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Category
              </label>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Select category" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All Categories">All Categories</SelectItem>
                  {categories.map((category) => (
                    <SelectItem key={category} value={category}>
                      {category}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Impact Score
              </label>
              <Slider
                min={0}
                max={50}
                step={10}
                value={ecoScoreFilter}
                onValueChange={setEcoScoreFilter}
              />
              <div className="flex justify-between text-sm text-gray-500 mt-1">
                <span>{ecoScoreFilter[0].toFixed(1)}</span>
              </div>
            </div>
          </div>

          <div className="md:col-span-3 space-y-4 pt-8 pr-5">
            <h2 className="text-3xl font-bold mb-6">Product Catalog</h2>
            {filteredProducts.length === 0 ? (
              <div className="text-center py-8">No products found</div>
            ) : (
              filteredProducts.map((product) => (
                <Card
                  key={product.product_id}
                  className="hover:shadow-lg transition-shadow"
                >
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-xl font-bold">
                      {product.product_name}
                    </CardTitle>
                    <Badge variant="secondary">{product.category}</Badge>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <p className="text-lg text-muted-foreground mb-1">
                          Brand:{" "}
                          <span className="font-bold text-lg">{product.brand_name}</span>
                        </p>
                        <div className="flex items-center">
                          <DollarSign className="h-4 w-4 text-green-600 mr-1" />
                          <span className="font-semibold">
                            ${product.price.toFixed(2)}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div className="flex items-center mb-1">
                          <Leaf className="h-4 w-4 text-green-600 mr-1" />
                          <span className="text-sm font-medium">Total Impact Score:</span>
                          <span className="ml-1 font-semibold">
                            {product.total_impact_score.toFixed(1)}/10
                          </span>
                        </div>
                        <div className="flex items-center">
                          <Star className="h-4 w-4 text-yellow-400 mr-1" />
                          <span className="text-sm font-medium">Rating:</span>
                          <span className="ml-1 font-semibold">
                            {(Math.random() * 2 + 3).toFixed(1)}/5
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex justify-between items-center space-x-4">
                        <Button
                        className="w-full mt-4 "
                        onClick={() => handleOpenModal(product.product_id)}
                        >
                        View Details
                        </Button>
                        <Button
                            className="w-full mt-4 bg-emerald-600"
                            onClick={() => handleAddToCart(product)}
                            disabled={isAdding}
                        >
                        {isAdding ? 'Adding...' : 'Add to Cart'}
                        </Button>
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      </div>

      {selectedProduct && (
        <ProductModal
          product={selectedProduct}
          isOpen={isModalOpen}
          onClose={handleCloseModal}
        />
      )}
    </div>
  );
}