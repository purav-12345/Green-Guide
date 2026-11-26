'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { ScrollArea } from "@/components/ui/scroll-area"
import { ShoppingCart, Leaf, Droplet, Globe, Menu, X } from 'lucide-react'
import { UserButton, useUser } from "@clerk/nextjs"
import { Progress } from "@/components/ui/progress"
import { motion } from 'framer-motion'
import src from '../../public/images/logo.png'
import Link from 'next/link'
import Image from 'next/image'

interface CartItem {
  _id: string
  product_id: string
  product_name: string
  brand_name: string
  category: string
  price: number
  quantity: number
  total_impact_score: number
  carbon_footprint: number
  water_footprint: number
}

interface CartData {
  items: CartItem[]
  total: number
}

const calculateTotalBill = (items: CartItem[]): number => {
    return items.reduce((sum, item) => sum + item.price * item.quantity, 0)
}

const fetchUser = async (fullName: string): Promise<any> => {
  const response = await fetch(`http://localhost:5000/api/user-profile/${fullName}`)
  if (!response.ok) {
    throw new Error('Failed to fetch user')
  }
  const data = await response.json();
  return data;
}

const fetchCart = async (fullName: any): Promise<CartData> => {
    const user = await fetchUser(fullName);
    const response = await fetch(`http://localhost:5000/api/user/cart/${user._id}`)
    if (!response.ok) {
        throw new Error('Failed to fetch cart')
    }
    return response.json()
}

export default function CartDisplay() {
  const [cart, setCart] = useState<CartData | null>(null)
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [error, setError] = useState<string | null>(null)
  const [ecoScore, setEcoScore] = useState<number | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState<boolean>(false)
  const { user } = useUser();

  const calculateEcoPoints = (item: CartItem): number => {
    // Assuming a simple calculation based on impact scores, carbon, and water footprints
    // Customize this calculation as needed
    const impactWeight = 0.5;
    const carbonWeight = 0.3;
    const waterWeight = 0.2;
  
    const ecoPoints = ((item.total_impact_score * impactWeight) + 
                      (item.carbon_footprint * carbonWeight) + 
                      (item.water_footprint * waterWeight)) * item.quantity;
    
    return ecoPoints;
  }
  

  useEffect(() => {
    const fetchEcoScore = async (fullName: any) => {
      try {
        const response = await fetch(`http://localhost:5000/api/user-profile/${fullName}`);
        if (!response.ok) {
          throw new Error('Failed to fetch user profile');
        }
        const data = await response.json();
        setEcoScore(data.eco_score); // Assuming `eco_score` is directly in the response
      } catch (error) {
        console.error('Error fetching eco score:', error);
        setEcoScore(0); // Fallback to 0 if there is an error
      }
    };

    if (user) {
      fetchEcoScore(user.fullName);
    }
  }, [user]);

  useEffect(() => {
    if (user) {
        const loadCart = async () => {
            try {
                setIsLoading(true)
                const fetchedCart = await fetchCart(user.fullName);
                setCart(fetchedCart)
            } catch (error) {
                setError('There was an error loading your cart. Please try again later.')
            } finally {
                setIsLoading(false)
            }
        }
        
        loadCart();
    }

  }, [user])

  if (isLoading) return <CartSkeleton />
  if (error) return <ErrorDisplay error={error} />

  const totalImpactScore = cart?.items.reduce((sum, item) => sum + item.total_impact_score, 0) || 0
  const maxPossibleScore = cart?.items.length * 100 || 0
  const overallImpactPercentage = (totalImpactScore / maxPossibleScore) * 100

  return (
    <div>
        <header className="text-emerald-600 shadow-md bg-white">
        <div className="container mx-auto px-4 py-6 flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <Image src={src} alt="Green Guide" className="w-48" />
            {/* <Leaf className="w-8 h-8" />
            <span className="text-2xl font-bold">Green Guide</span> */}
          </div>
          <nav className="hidden md:flex space-x-6">
            <a href="/home" className="hover:text-emerald-600 text-emerald-700 transition-colors">Home</a>
            <a href="/products" className="hover:text-emerald-600 text-emerald-700 transition-colors">Products</a>
            <a href="/analytics" className="hover:text-emerald-600 text-emerald-700 transition-colors">Analytics</a>
            <a href="/blogs" className="hover:text-emerald-600 text-emerald-700 transition-colors">Blog</a>
            <a href="/chatbot" className="hover:text-emerald-600 text-emerald-700 transition-colors">Green Genie</a>
          </nav>
          <div className="flex items-center space-x-4">
            <Link href="/cart">
              <ShoppingCart className="w-6 h-6 cursor-pointer text-emerald-700 hover:text-emerald-500 transition-colors" />
            </Link>
            <UserButton />
            <Link href="/profile">
              <Button variant="link" className="px-0">
              {user ? (
                <span className="text-emerald-800 font-semibold">{`${user.fullName}`}</span>
              ) : (
                <span className="text-gray-500">Not signed in</span>
              )}
              </Button>
            </Link>
            <button
              className="md:hidden"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
            >
              {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
        {isMenuOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="md:hidden bg-emerald-700 py-4"
          >
            <div className="container mx-auto px-4 flex flex-col space-y-2">
              <a href="/home" className="hover:text-emerald-200 text-white transition-colors">Home</a>
              <a href="/products" className="hover:text-emerald-200 text-white transition-colors">Products</a>
              <a href="/analytics" className="hover:text-emerald-200 text-white transition-colors">Analytics</a>
              <a href="/blogs" className="hover:text-emerald-200 text-white transition-colors">Blog</a>
              <a href="/chatbot" className="hover:text-emerald-200 text-white transition-colors">Green Genie</a>
            </div>
          </motion.nav>
        )}
      </header>
    
    <div className='min-h-screen pt-8 pb-16' style={{
        backgroundImage: 'url("https://plus.unsplash.com/premium_photo-1663951252522-03396eb55ad9?w=800&auto=format&fit=crop&q=60&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxzZWFyY2h8NXx8ZWNvJTIwZnJpZW5kbHl8ZW58MHx8MHx8fDA%3D")',
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
    }}>
        
    <div className='absolute mt-20 inset-0 bg-black bg-opacity-50 min-h-screen'></div>
    <Card className="relative w-full max-h-[90vh] max-w-3xl mx-auto bg-gradient-to-br from-green-50 to-blue-50 dark:from-green-900 dark:to-blue-900 shadow-xl">
      <CardHeader className="border-b border-green-200 dark:border-green-700">
        <CardTitle className="flex items-center gap-2 text-2xl text-green-700 dark:text-green-300">
          <ShoppingCart className="h-8 w-8" />
          Your Eco-Friendly Cart
        </CardTitle>
      </CardHeader>
      <CardContent className="p-6">
        <ScrollArea className="h-[400px] pr-4">
        {cart && cart.items.length > 0 ? (
            cart.items.map((item) => {
              const ecoPoints = calculateEcoPoints(item); // Calculate eco points per item
              return (
                <Card key={item._id} className="mb-4 overflow-hidden bg-white dark:bg-gray-800 shadow-md hover:shadow-lg transition-shadow duration-300">
                  <CardContent className="p-4">
                    <div className="flex items-center space-x-4">
                      <div className="flex-1">
                        <h3 className="font-semibold text-lg text-green-600 dark:text-green-400">{item.product_name}</h3>
                        <p className="text-sm text-gray-600 dark:text-gray-400">{item.brand_name}</p>
                        <p className="text-sm font-medium text-gray-700 dark:text-gray-300">Rs. {item.price.toFixed(2)} x {item.quantity}</p>
                      </div>
                      <div className="flex flex-col items-end space-y-2">
                        <p className="font-bold text-lg text-green-700 dark:text-green-300">Rs. {(item.price * item.quantity).toFixed(2)}</p>
                        <div className="bg-yellow-400 text-sm font-semibold text-orange-900 px-2 p-1 rounded-md">
                          {user ? (
                            <p>
                              ECO POINTS: <span>{ecoPoints.toFixed(0)}</span>
                            </p>
                          ) : (
                            <p>
                              ECO POINTS: <span>100</span>
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-sm">
                      <div className="flex items-center">
                        <Globe className="h-4 w-4 text-orange-500 mr-1" />
                        <span className="text-gray-600 dark:text-gray-400">Impact Score: {item.total_impact_score.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center">
                        <Leaf className="h-4 w-4 text-green-500 mr-1" />
                        <span className="text-gray-600 dark:text-gray-400">Carbon Footprint: {item.carbon_footprint.toFixed(2)}</span>
                      </div>
                      <div className="flex items-center">
                        <Droplet className="h-4 w-4 text-blue-500 mr-1" />
                        <span className="text-gray-600 dark:text-gray-400">Water Footprint: {item.water_footprint.toFixed(2)}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          ) : (
            <p className="text-center py-8 text-lg text-gray-600 dark:text-gray-400">Your cart is empty. Start shopping for eco-friendly products!</p>
          )}
        </ScrollArea>
      </CardContent>
      <CardFooter className="flex flex-col items-stretch gap-4 bg-green-100 dark:bg-green-800 p-6 rounded-b-lg">
        <div className="flex justify-between w-full text-lg font-semibold text-green-700 dark:text-green-300">
          <span>Total:</span>
          <span>Rs. {calculateTotalBill(cart?.items)}</span>
        </div>
        <div className="w-full">
          <p className="text-sm text-gray-600 dark:text-gray-400 mb-2">Overall Eco Impact:</p>
          <Progress value={overallImpactPercentage} className="h-2 bg-gray-300 dark:bg-gray-600" indicatorclassname="bg-green-500" />
          <p className="text-xs text-right mt-1 text-gray-600 dark:text-gray-400">{overallImpactPercentage.toFixed(2)}% Positive Impact</p>
        </div>
        <Button className="w-full bg-green-600 hover:bg-green-700 text-white" size="lg">
          Proceed to Eco-Friendly Checkout
        </Button>
      </CardFooter>
    </Card>
    </div>
    </div>
  )
}

function CartSkeleton() {
  return (
    <Card className="w-full max-w-3xl mx-auto bg-gradient-to-br from-green-50 to-blue-50 dark:from-green-900 dark:to-blue-900 shadow-xl">
      <CardHeader className="border-b border-green-200 dark:border-green-700">
        <Skeleton className="h-8 w-64" />
      </CardHeader>
      <CardContent className="p-6">
        <div className="space-y-4">
          {[...Array(3)].map((_, i) => (
            <Card key={i} className="overflow-hidden bg-white dark:bg-gray-800">
              <CardContent className="p-4">
                <div className="flex items-center space-x-4">
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-3/4" />
                    <Skeleton className="h-4 w-1/2" />
                    <Skeleton className="h-4 w-1/4" />
                  </div>
                  <div className="flex flex-col items-end space-y-2">
                    <Skeleton className="h-6 w-20" />
                    <Skeleton className="h-8 w-24" />
                  </div>
                </div>
                <div className="mt-4 flex items-center justify-between">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-4 w-1/3" />
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </CardContent>
      <CardFooter className="flex flex-col items-stretch gap-4 bg-green-100 dark:bg-green-800 p-6 rounded-b-lg">
        <div className="flex justify-between w-full">
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-6 w-24" />
        </div>
        <Skeleton className="h-2 w-full" />
        <Skeleton className="h-10 w-full" />
      </CardFooter>
    </Card>
  )
}

function ErrorDisplay({ error }: { error: string }) {
  return (
    <Card className="w-full max-w-3xl mx-auto bg-red-50 dark:bg-red-900 shadow-xl">
      <CardHeader>
        <CardTitle className="text-red-600 dark:text-red-400">Error</CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-gray-700 dark:text-gray-300">{error}</p>
      </CardContent>
      <CardFooter>
        <Button onClick={() => window.location.reload()} className="bg-red-600 hover:bg-red-700 text-white">
          Retry
        </Button>
      </CardFooter>
    </Card>
  )
}