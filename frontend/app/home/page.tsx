"use client";

import { useState, useEffect } from 'react'
import { circIn, motion, useAnimation } from 'framer-motion'
import { Menu, X, ChevronRight, Star, Search, ShoppingCart } from 'lucide-react'
import src from '../../public/images/logo.png'
import Image from 'next/image';
import { UserButton } from '@clerk/nextjs';
import { Button } from '@/components/ui/button';
import { useUser } from '@clerk/nextjs';
import Link from 'next/link';

export default function HomePage() {
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const controls = useAnimation()
  const { user } = useUser();

  useEffect(() => {
    controls.start({
      scale: [1, 1.1, 1],
      rotate: [0, 5, -5, 0],
      transition: { duration: 5, repeat: Infinity, repeatType: "reverse" }
    })
  }, [controls])

  const categories = [
    { name: 'Home & Living', icon: '🏠' },
    { name: 'Fashion', icon: '👚' },
    { name: 'Beauty', icon: '💄' },
    { name: 'Electronics', icon: '🔌' },
  ]

  const recommendations = [
    { name: 'Bamboo Toothbrush', image: '/placeholder.svg', rating: 4.5 },
    { name: 'Reusable Water Bottle', image: '/placeholder.svg', rating: 4.8 },
    { name: 'Organic Cotton T-shirt', image: '/placeholder.svg', rating: 4.2 },
  ]

  const trendingProducts = [
    { name: 'Solar Power Bank', image: '/placeholder.svg', rating: 4.7 },
    { name: 'Recycled Plastic Backpack', image: '/placeholder.svg', rating: 4.6 },
    { name: 'Biodegradable Phone Case', image: '/placeholder.svg', rating: 4.4 },
  ]

  const lastViewedProducts = [
    { name: 'Eco-friendly Yoga Mat', image: '/placeholder.svg', rating: 4.3 },
    { name: 'Stainless Steel Straws', image: '/placeholder.svg', rating: 4.9 },
    { name: 'Natural Deodorant', image: '/placeholder.svg', rating: 4.1 },
  ]

  const images = [
    'https://github.com/Himanshu2622/Green-Commerce/blob/main/public/images/1.jpg?raw=true',
    'https://github.com/Himanshu2622/Green-Commerce/blob/main/public/images/3.jpg?raw=true',
    'https://github.com/Himanshu2622/Green-Commerce/blob/main/public/images/4.jpg?raw=true',
    'https://github.com/Himanshu2622/Green-Commerce/blob/main/public/images/5.jpg?raw=true',
  ];
  
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentIndex((prevIndex) => (prevIndex + 1) % images.length);
    }, 3000); // 3 seconds delay for each image

    return () => clearInterval(interval); // Cleanup interval on unmount
  }, []);

  return (
    <div className="min-h-screen bg-white">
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

      <main className="container mx-auto px-4 py-8">
        <section className="mb-12">
        <motion.img
        className="bg-emerald-600 rounded-lg text-white text-center"
        src={images[currentIndex]}
        animate={{ opacity: 1, scale: 1 }}
        initial={{ opacity: 0, scale: 0.5 }}
        transition={{ duration: 0.5 }}
      >
      </motion.img>
        </section>

        <section className="mb-12">
          <div className="max-w-2xl mx-auto">
            <div className="relative">
              <input
                type="text"
                placeholder="Search for eco-friendly products..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-2 rounded-full border-2 border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-300"
              />
              <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-emerald-500" />
            </div>
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl font-semibold mb-6">Recommended for You</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {recommendations.map((product, index) => (
              <motion.div
                key={index}
                className="bg-white rounded-lg shadow-md overflow-hidden"
                whileHover={{ scale: 1.05 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <img src={product.image} alt={product.name} className="w-full h-48 object-cover" />
                <div className="p-4">
                  <h3 className="text-lg font-semibold mb-2">{product.name}</h3>
                  <div className="flex items-center">
                    <Star className="w-5 h-5 text-yellow-400 fill-current" />
                    <span className="ml-1">{product.rating}</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl font-semibold mb-6">Browse by Category</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {categories.map((category, index) => (
              <motion.div
                key={index}
                className="bg-emerald-100 rounded-lg p-6 text-center cursor-pointer"
                whileHover={{ backgroundColor: "#34D399", color: "#FFFFFF" }}
                transition={{ duration: 0.3 }}
              >
                <div className="text-4xl mb-2">{category.icon}</div>
                <div className="text-lg font-medium">{category.name}</div>
              </motion.div>
            ))}
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl font-semibold mb-6">Trending Products</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {trendingProducts.map((product, index) => (
              <motion.div
                key={index}
                className="bg-white rounded-lg shadow-md overflow-hidden"
                whileHover={{ scale: 1.05 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <img src={product.image} alt={product.name} className="w-full h-48 object-cover" />
                <div className="p-4">
                  <h3 className="text-lg font-semibold mb-2">{product.name}</h3>
                  <div className="flex items-center">
                    <Star className="w-5 h-5 text-yellow-400 fill-current" />
                    <span className="ml-1">{product.rating}</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>

        <section className="mb-12">
          <h2 className="text-2xl font-semibold mb-6">Last Viewed</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {lastViewedProducts.map((product, index) => (
              <motion.div
                key={index}
                className="bg-white rounded-lg shadow-md overflow-hidden"
                whileHover={{ scale: 1.05 }}
                transition={{ type: "spring", stiffness: 300 }}
              >
                <img src={product.image} alt={product.name} className="w-full h-48 object-cover" />
                <div className="p-4">
                  <h3 className="text-lg font-semibold mb-2">{product.name}</h3>
                  <div className="flex items-center">
                    <Star className="w-5 h-5 text-yellow-400 fill-current" />
                    <span className="ml-1">{product.rating}</span>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      </main>

      <footer className="bg-emerald-800 text-white py-8">
        <div className="container mx-auto px-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div>
              <h3 className="text-xl font-semibold mb-4">About Us</h3>
              <p className="text-emerald-200">We&apos;re committed to promoting eco-friendly products and sustainable living.</p>
            </div>
            <div>
              <h3 className="text-xl font-semibold mb-4">Quick Links</h3>
              <ul className="space-y-2">
                <li><a href="#" className="text-emerald-200 hover:text-white transition-colors">Home</a></li>
                <li><a href="#" className="text-emerald-200 hover:text-white transition-colors">Categories</a></li>
                <li><a href="#" className="text-emerald-200 hover:text-white transition-colors">About</a></li>
                <li><a href="#" className="text-emerald-200 hover:text-white transition-colors">Contact</a></li>
              </ul>
            </div>
            <div>
              <h3 className="text-xl font-semibold mb-4">Newsletter</h3>
              <p className="text-emerald-200 mb-4">Subscribe to our newsletter for eco-friendly tips and product updates.</p>
              <div className="flex">
                <input type="email" placeholder="Your email" className="bg-emerald-700 text-white px-4 py-2 rounded-l-md focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                <button className="bg-emerald-500 text-white px-4 py-2 rounded-r-md hover:bg-emerald-600 transition-colors">
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
          <div className="mt-8 text-center text-emerald-200">
            <p>&copy; 2024 Green Guide. All rights reserved.</p>
          </div>
        </div>
      </footer>
    </div>
  )
}