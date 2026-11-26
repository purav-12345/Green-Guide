"use client";
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { UserIcon, LeafIcon, ShoppingCart, UsersIcon, Mail, Menu, X, BoxIcon, CarIcon, FactoryIcon, RecycleIcon } from 'lucide-react';
import { UserButton, useUser } from '@clerk/nextjs';
import Image from 'next/image';
import src from "../../public/images/logo.png";
import Link from 'next/link';
import { motion } from 'framer-motion';

interface CartItem {
  _id: string;
  product_id: string;
  product_name: string;
  price: number;
  brand_name: string;
  category: string;
  water_footprint: number;
  carbon_footprint: number;
  total_impact_score: number;
  disposal_score: number;
  usage_score: number;
  transportation_score: number;
  manufacturing_score: number;
  raw_materials_score: number;
  raw_materials: string;
  quantity: number;
}

interface UserProfile {
  _id: string;
  name: string;
  email: string;
  imageUrl: string;
  eco_score: number;
  cart: string;
  preferences: { [key: string]: number };
  categories: string[];
}


const fetchUserProfile = async (fullName : any) => {
  const response = await fetch(`http://localhost:5000/api/user-profile/${fullName}`);
  if (!response.ok) {
    throw new Error('Failed to fetch user profile');
  }
  return response.json();
};


export default function EcoProfile() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cartData, setCartData] = useState<CartItem[] | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [ecoScore, setEcoScore] = useState<number | null>(null);
  const { user } = useUser();

  const calculateEcoScore = (cartItems: any[]): number => {
    let totalEcoScore = 0;

    // Loop through each item in the cart
    cartItems.forEach((item) => {
      // Assigning weights to different factors
      const impactWeight = 0.5;
      const carbonWeight = 0.3;
      const waterWeight = 0.2;

      // Invert the values: Lower values are better, so higher impact results in a penalty
      const impactScore = 100 - item.total_impact_score; // Inverting the score for better eco impact
      const carbonScore = 100 - item.carbon_footprint; // Inverting carbon footprint
      const waterScore = 100 - item.water_footprint; // Inverting water footprint

      // Normalize values to a scale (e.g., 0 to 100) and apply weights
      totalEcoScore +=
        ((impactScore * impactWeight) +
        (carbonScore * carbonWeight ) +
        (waterScore * waterWeight))* item.quantity;
    });
    
    return totalEcoScore;
  };

  const fetchUserCart = async (userCartId: string): Promise<void> => {
    try {
      const response = await fetch(`http://localhost:5000/api/cart/${userCartId}`);
      if (!response.ok) {
        throw new Error(`Failed to fetch cart: ${response.status}`);
      }
      
      const data = await response.json();
      setEcoScore(calculateEcoScore(data.items));
      setCartData(data.items);
      
      // Only update eco score if we have a valid profile and score
      if (profile?._id && ecoScore !== null) {
        console.log('Initiating eco score update:', ecoScore);
        await updateEcoScore(profile._id, ecoScore);
      } else {
        console.warn('Missing profile ID or invalid eco score');
      }

    } catch (err) {
      console.error('Error in fetchUserCart:', err);
      setError('Failed to load cart');
    }
  };


  const updateEcoScore = async (userId: string, ecoScore: number) => {
    try {
      console.log('Updating eco score for user:', userId, 'New score:', ecoScore);
      
      const response = await fetch(`http://localhost:5000/api/user/${userId}/eco-score`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ eco_score: ecoScore }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        console.error('Server error:', errorData);
        throw new Error(`Failed to update eco score: ${response.status}`);
      }

      const updatedUser = await response.json();
      console.log('Update successful:', updatedUser);
      
      // Update local state to reflect the change
      setProfile(prev => prev ? { ...prev, eco_score: ecoScore } : null);
      setEcoScore(ecoScore);
      
    } catch (error) {
      console.error('Error updating eco score:', error);
      setError('Failed to update eco score');
    }
  };


  useEffect(() => {
    if (user?.fullName) {
      const getUserProfile = async () => {
        setIsLoading(true);
        try {
          const data = await fetchUserProfile(user.fullName);
          setProfile(data);
          
          if (data?.cart) {
            await fetchUserCart(data.cart);
          } else {
            console.warn('No cart ID found in user profile');
          }
        } catch (err) {
          console.error('Error in getUserProfile:', err);
          setError(err instanceof Error ? err.message : 'Failed to load profile');
        } finally {
          setIsLoading(false);
        }
      };

      getUserProfile();
    }
  }, [user]);



  if (isLoading) return <ProfileSkeleton />;
  if (error) return <div>Error loading profile: {error}</div>;

  return (
    <div className="min-h-screen bg-white">
      <header className="text-emerald-600 shadow-md mb-4">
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
    <div className="container mx-auto p-4">
      
      
      <Card className="mb-8">
        <CardHeader className="flex flex-row justify-between items-center gap-4">
          <div className="flex flex-row items-center gap-4">
            <Avatar className="h-20 w-20">
              <AvatarImage src={user?.imageUrl} alt={profile?.name} />
              <AvatarFallback><UserIcon className="h-10 w-10" /></AvatarFallback>
            </Avatar>
            <div>
              <CardTitle className="text-2xl">{profile?.name}</CardTitle>
              <div className="text-md text-gray-600 flex gap-2 items-center">
                <Mail size={16}/>
                {profile?.email}
              </div>
            </div>
          </div>
          <div>
            <Button variant="default" className="w-full mb-2">Update Profile</Button>
            <Button variant="outline" className="w-full">Account Settings</Button>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-1">
            <Card className="bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-slate-500 via-emerald-400 to-teal-400 border-0 py-4 my-4" >
              <CardHeader className="text-2xl flex flex-row justify-between items-center">
                <div className="flex flex-col">
                  <CardTitle className="flex items-center gap-2">
                    <LeafIcon className="text-black" size={32} />
                    ECO SCORE
                  </CardTitle>
                  <h3 className="text-base mt-2">Measure the environmental impact of a your lifestyle in a competitive manner! </h3>
                </div>
                {ecoScore == 0 ? (<>
                <Link href="/products">
                  <Button className="bg-blue-700 text-base">Get Started!</Button>
                </Link>
                </>) : (<>
                <Link href="/analytics">
                  <Button className="bg-gray-900 text-base">View Leaderboard</Button>
                </Link>
                </>)}
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold mb-2">{ecoScore?.toFixed(0)}</div>
                <Progress value={ecoScore / 50} className="h-2" />
              </CardContent>
            </Card>
            <Card className="mb-8">
        <CardHeader className="text-2xl flex flex-row justify-between items-center">
          <CardTitle className="flex items-center gap-2">
            <ShoppingCart className="size-7 text-gray-500" />
            Cart
          </CardTitle>
        </CardHeader>
        <CardContent>
        <div className="mb-4">
            {cartData && cartData.length > 0 ? (
              <div className="space-y-4">
                {cartData.map((item, index) => (
                  <div
                    key={index}
                    className="flex justify-between items-center border border-gray-200 rounded-lg p-4 shadow-sm hover:shadow-md transition-shadow duration-200"
                  >
                    <div>
                      <h4 className="text-lg font-semibold text-gray-800">
                        {item.product_name}
                      </h4>
                      <p className="text-md text-gray-500">
                        Brand: {item.brand_name}
                      </p>
                      <div className="mt-1.5 text-sm capitalize text-center font-semibold text-blue-700 rounded-full py-1 bg-blue-100">
                        {item.category}
                      </div>
                    </div>
                    <div className="text-right">
                    <div className="grid grid-cols-2 gap-2">
                        <div className="text-left">
                          <p className="text-md font-medium text-gray-800">Price:</p>
                          <p className="text-md font-medium text-gray-800">Quantity:</p>
                          <p className="text-md font-medium text-gray-800">Total Price:</p>
                          <p className="text-md font-medium text-emerald-600">Impact Score:</p>
                        </div>
                        <div>
                          <p className="text-md text-gray-600">
                            <span className="font-semibold">₹{item.price.toFixed(2)}</span>
                          </p>
                          <p className="text-md text-gray-600">
                            <span className="font-semibold">{item.quantity}</span>
                          </p>
                          <p className="text-md text-gray-600">
                            <span className="font-semibold text-emerald-500">₹{(item.price * item.quantity).toFixed(2)}</span>
                          </p>
                          <p className="text-md text-gray-600">
                            <span className="font-semibold">{item.total_impact_score}</span>
                            <LeafIcon className="inline-block w-4 h-4 text-green-500 ml-1" title="Impact Score" />
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-center text-gray-500">Your cart is empty.</p>
            )}
          </div>
          <Link href="/cart">
            <Button variant="outline" className="w-full text-base py-1.5">Go to Cart</Button>
          </Link>
        </CardContent>
      </Card>
      <Card className="mb-8">
        <CardHeader className="text-2xl flex flex-row justify-between items-center">
          <CardTitle className="flex items-center gap-2">
            <LeafIcon className="text-emerald-600 size-8" />
            Focus On
          </CardTitle>
        </CardHeader>
        <CardContent>
  <div className="grid grid-cols-5 gap-4">
    {Object.entries(profile.preferences).map(([key, value]) => {
      let icon;
      let label;
      
      // Set appropriate icons and tags based on the value
      switch (key) {
        case 'disposal':
          icon = <RecycleIcon className="size-12 text-green-500" />;
          label = value <= 2 ? 'Low' : value <= 3 ? 'Medium' : 'High';
          break;
        case 'usage':
          icon = <BoxIcon className="size-12 text-blue-500" />;
          label = value <= 2 ? 'Low' : value <= 3 ? 'Medium' : 'High';
          break;
        case 'transportation':
          icon = <CarIcon className="size-12 text-yellow-500" />;
          label = value <= 2 ? 'Low' : value <= 3 ? 'Medium' : 'High';
          break;
        case 'manufacturing':
          icon = <FactoryIcon className="size-12 text-gray-500" />;
          label = value <= 2 ? 'Low' : value <= 3 ? 'Medium' : 'High';
          break;
        case 'rawMaterial':
          icon = <LeafIcon className="size-12 text-green-600" />;
          label = value <= 2 ? 'Low' : value <= 3 ? 'Medium' : 'High';
          break;
        default:
          icon = <LeafIcon className="size-12 text-gray-500" />;
          label = value <= 2 ? 'Low' : value <= 3 ? 'Medium' : 'High';
          break;
      }

      return (
        <div key={key} className="flex flex-col items-center justify-center">
          <div className="flex flex-col justify-center items-center text-base mt-2 gap-2 capitalize">{icon} {key}</div>
          <div className="text-sm text-blue-500">{label}</div>
        </div>
      );
      })}
      </div>
      </CardContent>
      </Card>

      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UsersIcon className="h-5 w-5 text-blue-500" />
            Categories
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-x-2">
            {profile.categories.map((category, index) => (
              <span key={index} className="bg-blue-200 text-blue-700 rounded-full px-4 py-1.5 text-sm font-[650]">
                {category}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>
          </div>
        </CardContent>
      </Card>
    </div>
  </div>
  );
}

function ProfileSkeleton() {
  return (
    <div className="container mx-auto p-4">
      <Card className="mb-8">
        <CardHeader className="flex flex-row items-center gap-4">
          <Skeleton className="h-20 w-20 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-4 w-24" />
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <Skeleton className="h-6 w-20" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-full mb-2" />
                <Skeleton className="h-2 w-full" />
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <Skeleton className="h-6 w-20" />
              </CardHeader>
              <CardContent>
                <div className="flex -space-x-2 overflow-hidden mb-4">
                  {[...Array(5)].map((_, index) => (
                    <Skeleton key={index} className="h-10 w-10 rounded-full" />
                  ))}
                </div>
                <Skeleton className="h-8 w-full" />
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
