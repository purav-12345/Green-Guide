'use client'

import { useState, useEffect } from 'react'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { Award, Eye, ShoppingCart, Trophy, Users } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import Image from 'next/image'
import { Progress } from '@/components/ui/progress'
import src from '../../public/photo1.jpg'
import logo from '../../public/images/logo.png'
import Link from 'next/link'
import { UserButton } from '@clerk/nextjs'
import { Button } from '@/components/ui/button'
import { motion } from 'framer-motion'
import { useUser } from '@clerk/nextjs'
import { Menu, X } from 'lucide-react'

export default function EcoAnalyticsDashboard() {
  const [isVisible, setIsVisible] = useState(false)
  const user=useUser();
  useEffect(() => {
    setIsVisible(true)
  }, [])

  const [isMenuOpen, setIsMenuOpen] = useState(false)
  // Mock leaderboard data - in production, this would come from your database
  const leaderboardData = [
    { name: "Mansi Dhamne", score: 269 },
    { name: "Alex Smith", score: 245 },
    { name: "Sarah Johnson", score: 238 },
    { name: "Mike Brown", score: 225 },
    { name: "Lisa Chen", score: 210 }
  ]

  // Calculate impact scores from cart items
  const cartImpactScores = {
    totalWaterFootprint: 91.33,
    totalCarbonFootprint: 4.41,
    totalImpactScore: 35.3
  }

  const categoryPerformance = [
    { name: 'General Household', eco: 35.3, total: 50 },
    { name: 'Personal Care', eco: 28, total: 40 },
    { name: 'Kitchen', eco: 22, total: 30 },
    { name: 'Electronics', eco: 15, total: 25 }
  ]

  return (
    <div className="min-h-screen">
      <header className="text-emerald-600 shadow-md bg-inherit">
        <div className="container mx-auto px-4 py-6 flex justify-between items-center">
          <div className="flex items-center space-x-2">
            <Image src={logo} alt="Green Guide" className="w-48" />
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

      <div className="relative bg-green-600 text-white py-12">
        <div className="absolute inset-0 overflow-hidden">
          <Image
            src={src}
            alt="Eco Friendly Background"
            width={1920}
            height={400}
            className="w-full h-full object-cover opacity-20"
          />
        </div>
        <div className="relative container mx-auto px-4">
          <h1 className="text-4xl font-bold mb-4">Your Eco Impact, Mansi!</h1>
          <p className="text-xl mb-8">Making sustainable choices with every purchase</p>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="bg-white/10 backdrop-blur-lg text-white border-0">
              <CardHeader>
                <CardTitle>Water Footprint Saved</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-4xl font-bold">{cartImpactScores.totalWaterFootprint.toFixed(2)} L</p>
                <p className="text-sm mt-2">Through eco-friendly purchases</p>
              </CardContent>
            </Card>
            <Card className="bg-white/10 backdrop-blur-lg text-white border-0">
              <CardHeader>
                <CardTitle>Carbon Footprint Reduced</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-4xl font-bold">{cartImpactScores.totalCarbonFootprint.toFixed(2)} kg</p>
                <Progress value={75} className="mt-2" />
              </CardContent>
            </Card>
            <Card className="bg-white/10 backdrop-blur-lg text-white border-0">
              <CardHeader>
                <CardTitle>Eco Score</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-4xl font-bold">269</p>
                <p className="text-sm mt-2">Top performer in your area!</p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <Card className="col-span-1 lg:col-span-2">
            <CardHeader>
              <CardTitle>Shopping Impact</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span>Total Impact Score</span>
                  <span className="font-bold">{cartImpactScores.totalImpactScore}</span>
                </div>
                <Progress value={70} className="w-full" />
                <div className="flex items-center justify-between">
                  <span>Most Purchased Category</span>
                  <span className="font-bold">General Household</span>
                </div>
                <div className="flex items-center space-x-2">
                  <Award className="text-yellow-500" />
                  <span>Top 5% Eco-conscious Shopper</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Eco Leaderboard</CardTitle>
              <CardDescription>Top 5 Eco-conscious Shoppers</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {leaderboardData.map((user, index) => (
                  <div key={index} className="flex items-center justify-between">
                    <div className="flex items-center space-x-2">
                      {index === 0 && <Trophy className="text-yellow-500 h-5 w-5" />}
                      <span className={index === 0 ? "font-bold" : ""}>{user.name}</span>
                    </div>
                    <span className="font-bold">{user.score}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8 pt-10">
          <Card className="col-span-1">
            <CardHeader>
              <CardTitle>Category Performance</CardTitle>
              <CardDescription>Eco-friendly products by category</CardDescription>
            </CardHeader>
            <CardContent>
              <BarChart width={500} height={300} data={categoryPerformance}>
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <CartesianGrid stroke="#eee" strokeDasharray="5 5"/>
                <Bar dataKey="eco" fill="#4ade80" name="Eco Score" />
                <Bar dataKey="total" fill="#22c55e" name="Target Score" />
              </BarChart>
            </CardContent>
          </Card>

          <Card className="col-span-1">
            <CardHeader>
              <CardTitle>Current Cart Analysis</CardTitle>
              <CardDescription>Impact breakdown of cart items</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <ShoppingCart className="text-green-500" />
                  <span>Items in Cart</span>
                </div>
                <span className="font-bold">4</span>
              </div>
              <div>
                <p className="mb-2">Bamboo Toothbrush (x3)</p>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>Raw Materials Score</span>
                    <span>8.9/10</span>
                  </div>
                  <Progress value={89} />
                  <div className="flex justify-between text-sm">
                    <span>Manufacturing Score</span>
                    <span>6.9/10</span>
                  </div>
                  <Progress value={69} />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}