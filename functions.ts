import { Function, FunctionsMap, OntologyEditFunction, Integer, Long, Double, Timestamp, Filters, EmailNotificationContent } from "@foundry/functions-api";
import { Action, Edits } from "@foundry/functions-api";
import { Objects, KeyDriversEsr, PartsLogic, VehicleDataLogic, ScoreCard, ObjectSet } from "@foundry/ontology-api"; //OneFaultLogic

export interface TopDrivers {
    rank: Double;
    values: {
        part: string;
        partDesc: string;
        count: Double;
    }
}


export class MyFunctions {
    //------------------------------------------------PURCHASE ORDER EXPORT HELPER FUNCTIONS--------------------------------------------------------------------
    //given a displayed vehicle records, returns a list of all relevant purchase orders to national
    @Function()
    public async collectPurchaseOrderNumbers(VehicleLogicSet: ObjectSet<VehicleDataLogic>): Promise<string[]>{
        const vehicleLogicData = await VehicleLogicSet.allAsync(); //data gets loaded in here
        const allPoNumbers = []
        for (const vehicle of vehicleLogicData) {
            const poNumbers = vehicle.poNumberToNatList
            if (Array.isArray(poNumbers)) {
                allPoNumbers.push(...poNumbers.filter((v): v is string => typeof v === "string"));
            } else if (typeof poNumbers === "string") {
                allPoNumbers.push(poNumbers);
            }
        }

        return Array.from(new Set(allPoNumbers));
    }

    //------------------------------------------------VECHILE INSIGHTS Data display logic-----------------------------------------------------------------------
    @Function()
    public async topDriversVehiclesDescription(all: boolean, oneFault: boolean, onePart: boolean): Promise<string>{
        if(oneFault === false && onePart === false && all === true){
            return "Displays all deadlined vehicles on the ESR and associated metrics."
        } else if(oneFault === true && onePart === false && all === false) {
            return "Displays all vehicles deadlined for a single fault on the ESR and associated metrics."
        } else if(oneFault === false && onePart === true && all === false) {
            return "Displays all deadlined vehicles on the ESR with a single part on order above SSA and associated metrics."
        } else {
            return ""
        }
    }
    
    @Function()
    public async displayAll(oneFault: boolean, onePart: boolean, all: boolean): Promise<boolean>{
        //display criteria
        if(oneFault === false && onePart === false && all === true){
            return true
        } else if(oneFault === false && onePart === false && all === false) {
            return false
        }else {
            //not display criteria
            return false
        }
        
    }

    @Function()
    public async displayOneFault(oneFault: boolean, onePart: boolean, all: boolean): Promise<boolean>{
        //display criteria
        if(all === false && onePart === false && oneFault === true){
            return true
        } else if(oneFault === false && onePart === false && all === false) {
            return false
        } else {
            //not display criteria
            return false
        }
    }

    @Function()
    public async displayOnePart(oneFault: boolean, onePart: boolean, all: boolean): Promise<boolean>{
        //display criteria
        if(all === false && oneFault === false && onePart === true){
            return true
        } else if(oneFault === false && onePart === false && all === false) {
            return false
        } else {
            //not display criteria
            return false
        }
    }

    //----------------------------------------PARTS INSIGHTS DATA FUNCTIONS---------------------------------------------------------------
    //variants impacted function backed col
    @Function()
    public async getPartsInsightVaraintsImpactedbyFilter(PartsLogicSet: ObjectSet<PartsLogic>): Promise<FunctionsMap<PartsLogic, Integer>> {
        const partsLogicData = await PartsLogicSet.allAsync(); //data gets loaded in here
        
        //write a function that takes table and filters it down then recalculates the variants impacted
        const  resultMap = new FunctionsMap<PartsLogic, Integer>();
    

        //map the part numbers to a list of lins
        const partsToLins = new Map<string, Set<string>>();

        for (const part of partsLogicData) {
            const partNum = part.partsMaterialNumber ?? "";
            const lin = part.linShortname ?? "";

            //instantiate
            if(!partsToLins.has(partNum)) {
                partsToLins.set(partNum, new Set<string>);
            }
            //add lin to list
            if(lin) {
                partsToLins.get(partNum)!.add(lin);
            }
        }

        //map the part numbers to the number of lins
        const  partToLinCount = new Map<string, number>
        for (const [partNum, lins] of partsToLins.entries()){
            partToLinCount.set(partNum, lins.size)
        }

        //map the part, count back to the records
        for (const part of partsLogicData) {
            const partNum = part.partsMaterialNumber ?? "";
            const lin = part.linShortname ?? "";
            
            const count = partToLinCount.get(partNum) ?? 0;
            resultMap.set(part, count as Integer)

        }
        //resulting map should be part material number, live impacted variants and impacted vehicles
        return resultMap;
    }

    //vehicles impacted function backed col
    @Function()
    public async getPartsInsightVehiclesImpactedbyFilter(PartsLogicSet: ObjectSet<PartsLogic>): Promise<FunctionsMap<PartsLogic, Integer>> {
        const partsLogicData = await PartsLogicSet.allAsync(); //data gets loaded in here
        
        //write a function that takes table and filters it down then recalculates the vehicles impacted
        const  resultMap = new FunctionsMap<PartsLogic, Integer>();
    

        //map the part numbers to a list of serial counts
        const partsToSerialCnt = new Map<string, Set<number>>();

        for (const part of partsLogicData) {
            const partNum = part.partsMaterialNumber ?? "";
            const lin = part.linShortname ?? "";
            const serialCnt = part.numOfVehicles ?? 0;

            //instantiate
            if(!partsToSerialCnt.has(partNum)) {
                partsToSerialCnt.set(partNum, new Set<number>);
            }
            //add serial count to list
            if(serialCnt) {
                partsToSerialCnt.get(partNum)!.add(serialCnt);
            }
        }

        //map the part numbers to the number of lins
        const  partToSerialSum = new Map<string, number>
        for (const [partNum, counts] of partsToSerialCnt.entries()){
            const sum = Array.from(counts).reduce((acc, val) => acc + val, 0);
            partToSerialSum.set(partNum, sum);
        }

        //map the part, count back to the records
        for (const part of partsLogicData) {
            const partNum = part.partsMaterialNumber ?? "";
            const lin = part.linShortname ?? "";
            
            const count = partToSerialSum.get(partNum) ?? 0;
            resultMap.set(part, count as Integer)

        }
        //resulting map should be part material number, live impacted variants and impacted vehicles
        return resultMap;
    }

    //make a function that filters out duplicates of the part niins 
    @Function()
    public async removeDuplicates(PartsLogicSet: ObjectSet<PartsLogic>): Promise<string[]>  {
        const allParts = await PartsLogicSet.all();
    
        const seen = new Map<string, string>();
        const duplicates: string[] = [];
        
        for (const part of allParts) {
            // Create a composite key from the specified columns
            const key = `${part.partsMaterialNumber}|${part.partsMaterialDescription}|${part.pmo}|${part.unitPrice}|${part.sourceOfSupplyCode}|${part.weaponSystemEc}|${part.partEc}`;
            const primaryKeyStr = part.primaryKey.pk1;
            if (seen.has(key)) {
                // This is a duplicate - add its primary key or identifier
                duplicates.push(primaryKeyStr);
            } else {
                seen.set(key, primaryKeyStr);
            }
        }

        const pks = Array.from(seen.values());
        
        return pks;
    }

    @Function()
    public async getTopDriversVariant(partsLogicSet: ObjectSet<PartsLogic>): Promise<TopDrivers[]> {
        
        const allParts = await partsLogicSet.all();
        
        const partToLins = new Map<string, string[]>();
        const partToDesc = new Map<string, string>();
        
        for (const part of allParts) {
            const partNum = part.partsMaterialNumber ?? "";
            const lin = part.linShortname ?? "";
            const desc = part.partsMaterialDescription ?? "";
            
            if (!partToLins.has(partNum)) {
                partToLins.set(partNum, []);
            }
            partToLins.get(partNum)!.push(lin);

            if (!partToDesc.has(partNum)) {
                partToDesc.set(partNum, desc);
            }
        }
        
        // Convert to results
        //const results: TopDrivers[] = [];
        const results: Array<{part: string, partDesc: string, countVariantImpacted: number, rank: number}> = [];
            
        for (const [partNum, lins] of partToLins.entries()) {
            results.push({
                part: partNum,
                partDesc: partToDesc.get(partNum) ?? "",
                countVariantImpacted: lins.length,
                rank: 0  // Will set after sorting
            });
        }
    

        // Sort and rank
        results.sort((a, b) => b.countVariantImpacted - a.countVariantImpacted);
        const top5 = results.slice(0, 5);
        top5.forEach((item, index) => {
            item.rank = index + 1;
        });

        // Transform to TopDrivers format with values object
        return top5.map(item => ({
            rank: item.rank as Double,
            values: {
                part: item.part,
                partDesc: item.partDesc,
                count: item.countVariantImpacted as Double
            }
        }));
    }

    @Function()
    public async getTopDriversVehicle(partsLogicSet: ObjectSet<PartsLogic>):  Promise<TopDrivers[]> {
        
        const allParts = await partsLogicSet.all();
        
        const partToSerialCnt = new Map<string, number[]>();
        const partToDesc = new Map<string, string>();
        
        for (const part of allParts) {
            const partNum = part.partsMaterialNumber ?? "";
            const desc = part.partsMaterialDescription ?? "";
            const serialCnt = part.numOfVehicles ?? 0;
            
            if (!partToSerialCnt.has(partNum)) {
                partToSerialCnt.set(partNum, []);
            }
            partToSerialCnt.get(partNum)!.push(serialCnt);

            if (!partToDesc.has(partNum)) {
                partToDesc.set(partNum, desc);
            }
        }

        const results: Array<{part: string, partDesc: string, countVehicleImpacted: number, rank: number}> = [];
        
        for (const [partNum, counts] of partToSerialCnt.entries()) {
            results.push({
                part: partNum,
                partDesc: partToDesc.get(partNum) ?? "",
                countVehicleImpacted: counts.reduce((sum, num) => sum + num, 0),
                rank: 0  // Will set after sorting
            });
        }

        // Sort and rank
        results.sort((a, b) => b.countVehicleImpacted - a.countVehicleImpacted);
        const top5 = results.slice(0, 5);
        top5.forEach((item, index) => {
            item.rank = index + 1;
        });

        // Transform to TopDrivers format with values object
        return top5.map(item => ({
            rank: item.rank as Double,
            values: {
                part: item.part,
                partDesc: item.partDesc,
                count: item.countVehicleImpacted as Double
            }
        }));
    }
    
    //-----------------------------------------SCORE CARD FUNCTIONS------------------------------------------------------------------
    //BY VEHICLE LOGIC
    //query score card data for score card metrics
    @Function()
    public async getScoreCardSingleFaultVehicles(pmo: string): Promise<Long> {
        const data = await Objects.search().scoreCard()
                                    .filter((d: any) => d.pmo.exactMatch(pmo)) //must specify the type of parameter d either any or "ScoreCardType"
                                    .allAsync();
        const record = data[0]

        const qty = record ? record["pmoQtyOneFault"] ?? 0 : 0;

        return qty;
    }

    @Function()
    public async getScoreCardSingleFaultVehiclesPAETotal(pmos: string[]): Promise<Long> {
         // Call your existing function for each PMO and await all results
        const oneFaultCounts = await Promise.all(
            pmos.map(pmo => this.getScoreCardSingleFaultVehicles(pmo))
        );

        // Sum the results (assuming each is a number or can be converted to number)
        const total = oneFaultCounts.reduce((sum, qty) => sum + Number(qty), 0);

        // Return as Long (assuming Long is imported from "long")
        return total
    }

    @Function()
    public async getScoreCardSingleOrderVehicles(pmo: string): Promise<Long> {
        const data = await Objects.search().scoreCard()
                                    .filter((d: any) => d.pmo.exactMatch(pmo))
                                    .allAsync();
        const record = data[0]

        const qty = record ? record["pmoQtyOnePurchase"] ?? 0 : 0;

        return qty;
    }

    @Function()
    public async getScoreCardSingleOrderVehiclesPAETotal(pmos: string[]): Promise<Long> {
         // Call your existing function for each PMO and await all results
        const onePurchaseCounts = await Promise.all(
            pmos.map(pmo => this.getScoreCardSingleOrderVehicles(pmo))
        );

        // Sum the results (assuming each is a number or can be converted to number)
        const total = onePurchaseCounts.reduce((sum, qty) => sum + Number(qty), 0);

        // Return as Long (assuming Long is imported from "long")
        return total
    }


    @Function()
    public async getScoreCardTotalVehicles(pmo: string): Promise<Long> {
        const data = await Objects.search().scoreCard()
                                    .filter((d: any) => d.pmo.exactMatch(pmo)) //must specify the type of parameter d either any or "ScoreCardType"
                                    .allAsync();
        const record = data[0]

        const qty = record ? record["pmoNumberOfVehicles"] ?? 0 : 0;

        return qty;
    }

    @Function()
    public async getScoreCardVariantsImpacted(pmo: string): Promise<Long> {
        const data = await Objects.search().scoreCard()
                                    .filter((d: any) => d.pmo.exactMatch(pmo)) //must specify the type of parameter d either any or "ScoreCardType"
                                    .allAsync();
        
        //iterate and get a count on nonzeros in qty one fault column
        let count = 0
        data.forEach(row => {
            const oneF = row.qtyOneFault
            if(oneF !== 0){
                count += 1
            }
        })

        return count;
    }

    @Function()
    public async getScoreCardTotalVariants(pmo: string): Promise<Long> {
        const data = await Objects.search().scoreCard()
                                    .filter((d: any) => d.pmo.exactMatch(pmo)) //must specify the type of parameter d either any or "ScoreCardType"
                                    .allAsync();
        
        //iterate and get a count of all variants
        let count = 0
        data.forEach(row => {
            count += 1
        })

        return count;
    }


    //BY Variant logic
     @Function()
    public async getScoreCardSingleFaultVehiclesByVariant(pdmo: string): Promise<Long> {
        const data = await Objects.search().scoreCard()
                                    .filter((d: any) => d.model_number_normalized.exactMatch(pdmo)) //must specify the type of parameter d either any or "ScoreCardType"
                                    .allAsync();
        const record = data[0]

        const qty = record ? record["qtyOneFault"] ?? 0 : 0;

        return qty;
    }

    @Function()
    public async getScoreCardTotalVehiclesByVariant(pdmo: string): Promise<Long> {
        const data = await Objects.search().scoreCard()
                                    .filter((d: any) => d.model_number_normalized.exactMatch(pdmo)) //must specify the type of parameter d either any or "ScoreCardType"
                                    .allAsync();
        const record = data[0]

        const qty = record ? record["numberOfVehicles"] ?? 0 : 0;

        return qty;
    }

}
    
